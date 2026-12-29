use crate::protocol::akko::{AkkoDriver, AkkoKbOptions, AkkoLedParams, AkkoSleepTimes};
use crate::state::AppState;
use crate::tray::update_tray;
use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, Runtime};

const COALESCE_WINDOW: Duration = Duration::from_millis(28);
const RECONCILE_DELAY: Duration = Duration::from_millis(450);

#[derive(Default, Clone, Debug)]
pub struct AkkoQueue {
    pub pending_profile: Option<u8>,
    pub pending_led: Option<AkkoLedParams>,
    pub pending_side_led: Option<AkkoLedParams>,
    pub pending_debounce: Option<u8>,
    pub pending_report_rate: Option<(u8, u16)>,
    pub pending_kb_options: Option<(u8, AkkoKbOptions)>,
    pub pending_sleep: Option<AkkoSleepTimes>,
    pub needs_reconcile: bool,
    pub reconcile_after: Option<Instant>,
}

impl AkkoQueue {
    pub fn has_pending(&self) -> bool {
        self.pending_profile.is_some()
            || self.pending_led.is_some()
            || self.pending_side_led.is_some()
            || self.pending_debounce.is_some()
            || self.pending_report_rate.is_some()
            || self.pending_kb_options.is_some()
            || self.pending_sleep.is_some()
    }

    pub fn take_pending(&mut self) -> AkkoQueue {
        AkkoQueue {
            pending_profile: self.pending_profile.take(),
            pending_led: self.pending_led.take(),
            pending_side_led: self.pending_side_led.take(),
            pending_debounce: self.pending_debounce.take(),
            pending_report_rate: self.pending_report_rate.take(),
            pending_kb_options: self.pending_kb_options.take(),
            pending_sleep: self.pending_sleep.take(),
            needs_reconcile: false,
            reconcile_after: None,
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeviceErrorPayload {
    device: &'static str,
    message: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AkkoSyncPayload {
    status: &'static str,
    message: Option<String>,
}

#[derive(Clone)]
pub struct AkkoWorker {
    inner: Arc<(Mutex<AkkoQueue>, Condvar)>,
}

impl Default for AkkoWorker {
    fn default() -> Self {
        Self::new()
    }
}

impl AkkoWorker {
    pub fn new() -> Self {
        Self {
            inner: Arc::new((Mutex::new(AkkoQueue::default()), Condvar::new())),
        }
    }

    pub fn enqueue_profile(&self, profile: u8) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_profile = Some(profile);
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_led(&self, params: AkkoLedParams) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_led = Some(params);
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_side_led(&self, params: AkkoLedParams) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_side_led = Some(params);
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_debounce(&self, debounce_ms: u8) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_debounce = Some(debounce_ms);
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_report_rate(&self, profile: u8, rate_hz: u16) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_report_rate = Some((profile, rate_hz));
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_kb_options(&self, profile: u8, options: AkkoKbOptions) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_kb_options = Some((profile, options));
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn enqueue_sleep(&self, sleep: AkkoSleepTimes) {
        let (lock, cvar) = &*self.inner;
        let mut q = lock.lock().unwrap();
        q.pending_sleep = Some(sleep);
        q.needs_reconcile = false;
        q.reconcile_after = None;
        cvar.notify_one();
    }

    pub fn spawn<R: Runtime>(&self, app: AppHandle<R>) {
        let inner = self.inner.clone();
        thread::spawn(move || {
            let mut driver: Option<AkkoDriver> = None;
            let mut last_error_msg: Option<String> = None;

            loop {
                let (batch, do_reconcile) = {
                    let (lock, cvar) = &*inner;
                    let mut q = lock.lock().unwrap();

                    loop {
                        if q.has_pending() {
                            break;
                        }
                        if q.needs_reconcile {
                            let target = q.reconcile_after.unwrap_or_else(Instant::now);
                            let now = Instant::now();
                            if now >= target {
                                break;
                            }
                            let wait_for = target.duration_since(now);
                            let (next_q, _) = cvar.wait_timeout(q, wait_for).unwrap();
                            q = next_q;
                        } else {
                            q = cvar.wait(q).unwrap();
                        }
                    }

                    if q.has_pending() {
                        drop(q);
                        // Short burst-coalescing window so rapid effect clicks or slider drags
                        // collapse into a single final HID command without flooding MCU EP0.
                        thread::sleep(COALESCE_WINDOW);
                        let mut q2 = lock.lock().unwrap();
                        (Some(q2.take_pending()), false)
                    } else if q.needs_reconcile {
                        q.needs_reconcile = false;
                        q.reconcile_after = None;
                        (None, true)
                    } else {
                        (None, false)
                    }
                };

                if let Some(work) = batch {
                    let state = app.state::<AppState>();
                    let _ = app.emit(
                        "akko-sync",
                        AkkoSyncPayload {
                            status: "syncing",
                            message: None,
                        },
                    );
                    let _guard = state.akko_lock.lock().unwrap();

                    if driver.is_none() {
                        match AkkoDriver::open() {
                            Ok(d) => driver = Some(d),
                            Err(e) => {
                                let _ = app.emit(
                                    "akko-sync",
                                    AkkoSyncPayload {
                                        status: "error",
                                        message: Some(e.clone()),
                                    },
                                );
                                emit_error_once(&app, &mut last_error_msg, e);
                                continue;
                            }
                        }
                    }

                    let mut write_err: Option<String> = None;
                    if let Some(ref mut d) = driver {
                        if let Some(profile) = work.pending_profile {
                            if let Err(e) = d.set_profile_fast(profile) {
                                write_err = Some(e);
                            }
                        }
                        if write_err.is_none() {
                            if let Some(ref led) = work.pending_led {
                                if let Err(e) = d.set_led_fast(led) {
                                    write_err = Some(e);
                                }
                            }
                        }
                        if write_err.is_none() {
                            if let Some(ref sled) = work.pending_side_led {
                                if let Err(e) = d.set_side_led_fast(sled) {
                                    write_err = Some(e);
                                }
                            }
                        }
                        if write_err.is_none() {
                            if let Some(debounce) = work.pending_debounce {
                                if let Err(e) = d.set_debounce_fast(debounce) {
                                    write_err = Some(e);
                                }
                            }
                        }
                        if write_err.is_none() {
                            if let Some((profile, rate_hz)) = work.pending_report_rate {
                                if let Err(e) = d.set_report_rate_fast(profile, rate_hz) {
                                    write_err = Some(e);
                                }
                            }
                        }
                        if write_err.is_none() {
                            if let Some((profile, ref opts)) = work.pending_kb_options {
                                if let Err(e) = d.set_kb_options_fast(profile, opts) {
                                    write_err = Some(e);
                                }
                            }
                        }
                        if write_err.is_none() {
                            if let Some(ref sleep) = work.pending_sleep {
                                if let Err(e) = d.set_sleep_fast(sleep) {
                                    write_err = Some(e);
                                }
                            }
                        }
                    }

                    drop(_guard);
                    state.mark_user_activity();

                    if let Some(e) = write_err {
                        driver = None;
                        let _ = app.emit(
                            "akko-sync",
                            AkkoSyncPayload {
                                status: "error",
                                message: Some(e.clone()),
                            },
                        );
                        emit_error_once(&app, &mut last_error_msg, e);
                    } else {
                        last_error_msg = None;
                        let _ = app.emit(
                            "akko-sync",
                            AkkoSyncPayload {
                                status: "synced",
                                message: None,
                            },
                        );
                        let (lock, _) = &*inner;
                        let mut q = lock.lock().unwrap();
                        if !q.has_pending() {
                            q.needs_reconcile = true;
                            q.reconcile_after = Some(Instant::now() + RECONCILE_DELAY);
                        }
                    }
                } else if do_reconcile {
                    // Check again that no fresh edits arrived before acquiring the lock.
                    let should_skip = inner.0.lock().unwrap().has_pending();
                    if should_skip {
                        continue;
                    }
                    let state = app.state::<AppState>();
                    let _guard = state.akko_lock.lock().unwrap();
                    if let Some(ref mut d) = driver {
                        if let Ok(status) = d.read_status() {
                            let mut ov = state.overview.lock().unwrap();
                            ov.keyboard = Some(status);
                            ov.updated_at_ms = SystemTime::now()
                                .duration_since(UNIX_EPOCH)
                                .map(|dur| dur.as_millis() as u64)
                                .unwrap_or(0);
                            let snap = ov.clone();
                            drop(ov);
                            drop(_guard);
                            update_tray(&app, &snap);
                            let _ = app.emit("devices-updated", &snap);
                        }
                    }
                }
            }
        });
    }
}

fn emit_error_once<R: Runtime>(app: &AppHandle<R>, last: &mut Option<String>, msg: String) {
    if last.as_deref() == Some(msg.as_str()) {
        return;
    }
    *last = Some(msg.clone());
    let _ = app.emit(
        "device-error",
        DeviceErrorPayload {
            device: "keyboard",
            message: msg,
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coalesces_rapid_led_updates_to_latest() {
        let worker = AkkoWorker::new();
        for mode in 1..=10u8 {
            worker.enqueue_led(AkkoLedParams {
                mode,
                speed: 2,
                brightness: 3,
                direction: 0,
                dazzle: false,
                r: mode * 10,
                g: 100,
                b: 200,
                userpic_slot: 0,
            });
        }
        let mut q = worker.inner.0.lock().unwrap();
        let taken = q.take_pending();
        assert_eq!(taken.pending_led.unwrap().mode, 10);
        assert!(!q.has_pending());
    }
}
