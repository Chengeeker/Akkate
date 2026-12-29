use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::{AppHandle, Runtime};

pub struct AudioVizController {
    running: Arc<AtomicBool>,
    handle: Mutex<Option<thread::JoinHandle<()>>>,
}

impl Default for AudioVizController {
    fn default() -> Self {
        Self::new()
    }
}

impl AudioVizController {
    pub fn new() -> Self {
        Self {
            running: Arc::new(AtomicBool::new(false)),
            handle: Mutex::new(None),
        }
    }

    pub fn is_running(&self) -> bool {
        self.running.load(Ordering::Relaxed)
    }

    pub fn stop(&self) {
        self.running.store(false, Ordering::SeqCst);
        if let Some(h) = self.handle.lock().unwrap().take() {
            let _ = h.join();
        }
    }

    #[cfg(windows)]
    pub fn start<R: Runtime>(
        &self,
        app: AppHandle<R>,
        mode: u8,
        style: u8,
        brightness: u8,
    ) -> Result<(), String> {
        use crate::protocol::akko::{AkkoDriver, AkkoLedParams};
        use crate::state::AppState;
        use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
        use cpal::SampleFormat;
        use std::f32::consts::PI;
        use std::time::Duration;
        use tauri::Manager;

        if mode != 20 && mode != 22 {
            return Err("音乐律动仅支持模式 20（图案）或 22（柱状）".to_string());
        }

        self.stop();

        // Put the keyboard into music mode before streaming frames.
        {
            let state = app.state::<AppState>();
            let _guard = state.akko_lock.lock().unwrap();
            let mut driver = AkkoDriver::open()?;
            driver.set_led_fast(&AkkoLedParams {
                mode,
                speed: 2,
                brightness: brightness.min(4),
                direction: style.min(2),
                dazzle: true,
                r: 255,
                g: 255,
                b: 255,
                userpic_slot: 0,
            })?;
        }

        let running = Arc::new(AtomicBool::new(true));
        let running_flag = running.clone();
        self.running.store(true, Ordering::SeqCst);
        let shared_running = self.running.clone();

        let join = thread::spawn(move || {
            let host = cpal::default_host();
            let Some(device) = host.default_output_device() else {
                shared_running.store(false, Ordering::SeqCst);
                return;
            };
            let Ok(supported) = device.default_output_config() else {
                shared_running.store(false, Ordering::SeqCst);
                return;
            };
            let sample_rate = supported.sample_rate().0.max(8000) as f32;
            let channels = supported.channels().max(1) as usize;
            let sample_format = supported.sample_format();
            let stream_config: cpal::StreamConfig = supported.into();

            let ring = Arc::new(Mutex::new(Vec::<f32>::with_capacity(2048)));
            let ring_cb = ring.clone();

            let push_samples = move |mono_iter: &mut dyn Iterator<Item = f32>| {
                if let Ok(mut buf) = ring_cb.try_lock() {
                    buf.extend(mono_iter);
                    if buf.len() > 2048 {
                        let drop_n = buf.len() - 2048;
                        buf.drain(0..drop_n);
                    }
                }
            };

            let stream_res = match sample_format {
                SampleFormat::F32 => {
                    let ring_f32 = ring.clone();
                    device.build_input_stream(
                        &stream_config,
                        move |data: &[f32], _| {
                            if let Ok(mut buf) = ring_f32.try_lock() {
                                for frame in data.chunks(channels) {
                                    let sum: f32 = frame.iter().copied().sum();
                                    buf.push(sum / frame.len() as f32);
                                }
                                if buf.len() > 2048 {
                                    let drop_n = buf.len() - 2048;
                                    buf.drain(0..drop_n);
                                }
                            }
                        },
                        |_| {},
                        None,
                    )
                }
                SampleFormat::I16 => {
                    let ring_i16 = ring.clone();
                    device.build_input_stream(
                        &stream_config,
                        move |data: &[i16], _| {
                            if let Ok(mut buf) = ring_i16.try_lock() {
                                for frame in data.chunks(channels) {
                                    let sum: f32 =
                                        frame.iter().map(|&s| s as f32 / i16::MAX as f32).sum();
                                    buf.push(sum / frame.len() as f32);
                                }
                                if buf.len() > 2048 {
                                    let drop_n = buf.len() - 2048;
                                    buf.drain(0..drop_n);
                                }
                            }
                        },
                        |_| {},
                        None,
                    )
                }
                SampleFormat::U16 => {
                    let ring_u16 = ring.clone();
                    device.build_input_stream(
                        &stream_config,
                        move |data: &[u16], _| {
                            if let Ok(mut buf) = ring_u16.try_lock() {
                                for frame in data.chunks(channels) {
                                    let sum: f32 = frame
                                        .iter()
                                        .map(|&s| (s as f32 - 32768.0) / 32768.0)
                                        .sum();
                                    buf.push(sum / frame.len() as f32);
                                }
                                if buf.len() > 2048 {
                                    let drop_n = buf.len() - 2048;
                                    buf.drain(0..drop_n);
                                }
                            }
                        },
                        |_| {},
                        None,
                    )
                }
                _ => {
                    let _ = push_samples;
                    shared_running.store(false, Ordering::SeqCst);
                    return;
                }
            };
            let _ = push_samples;

            let Ok(stream) = stream_res else {
                shared_running.store(false, Ordering::SeqCst);
                return;
            };
            if stream.play().is_err() {
                shared_running.store(false, Ordering::SeqCst);
                return;
            }

            // 32 log-spaced target frequencies (60 Hz .. 10 kHz) using lightweight Goertzel filterbank.
            let win_len = 512usize;
            let mut freqs = [0f32; 32];
            let mut coeffs = [0f32; 32];
            let f_min = 60.0f32;
            let f_max = 10_000.0f32.min(sample_rate * 0.45);
            for i in 0..32 {
                let ratio = i as f32 / 31.0;
                let f = f_min * (f_max / f_min).powf(ratio);
                freqs[i] = f;
                let omega = 2.0 * PI * f / sample_rate;
                coeffs[i] = 2.0 * omega.cos();
            }

            let mut smooth = [0.0f32; 32];
            let mut driver: Option<AkkoDriver> = None;

            while running_flag.load(Ordering::Relaxed) && shared_running.load(Ordering::Relaxed) {
                let samples: Vec<f32> = {
                    let guard = ring.lock().unwrap();
                    if guard.len() >= win_len {
                        guard[guard.len() - win_len..].to_vec()
                    } else {
                        vec![]
                    }
                };

                if samples.len() == win_len {
                    let mut bands = [0u8; 32];
                    for (b, &coeff) in coeffs.iter().enumerate() {
                        let mut s1 = 0.0f32;
                        let mut s2 = 0.0f32;
                        for (idx, &x) in samples.iter().enumerate() {
                            let hann =
                                0.5 * (1.0 - (2.0 * PI * idx as f32 / (win_len as f32 - 1.0)).cos());
                            let s0 = x * hann + coeff * s1 - s2;
                            s2 = s1;
                            s1 = s0;
                        }
                        let power = (s1 * s1 + s2 * s2 - coeff * s1 * s2).max(0.0);
                        let mag = power.sqrt() / (win_len as f32 * 0.16);
                        // Gentle high-frequency tilt compensation so treble bars still dance.
                        let boosted = mag * (1.0 + (b as f32 / 31.0) * 1.6);
                        let gated = if boosted < 0.04 { 0.0 } else { boosted };
                        let target = (gated.sqrt() * 6.5).clamp(0.0, 6.0);
                        if target > smooth[b] {
                            smooth[b] = smooth[b] * 0.35 + target * 0.65;
                        } else {
                            smooth[b] = smooth[b] * 0.72 + target * 0.28;
                        }
                        bands[b] = smooth[b].round().clamp(0.0, 6.0) as u8;
                    }

                    let state = app.state::<AppState>();
                    if let Ok(_guard) = state.akko_lock.try_lock() {
                        if driver.is_none() {
                            driver = AkkoDriver::open().ok();
                        }
                        if let Some(ref mut d) = driver {
                            if d.send_audio_bands(&bands).is_err() {
                                driver = None;
                            }
                        }
                    }
                }

                thread::sleep(Duration::from_millis(30));
            }

            drop(stream);
            shared_running.store(false, Ordering::SeqCst);
        });

        *self.handle.lock().unwrap() = Some(join);
        let _ = running;
        Ok(())
    }

    #[cfg(not(windows))]
    pub fn start<R: Runtime>(
        &self,
        _app: AppHandle<R>,
        _mode: u8,
        _style: u8,
        _brightness: u8,
    ) -> Result<(), String> {
        Err("音乐律动采集当前仅支持 Windows WASAPI".to_string())
    }
}
