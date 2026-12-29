use crate::hid::{enumerate_hid_devices, FeatureHidHandle, HidDeviceInfo};
use serde::{Deserialize, Serialize};
use std::thread;
use std::time::Duration;

pub const AKKO_VID: u16 = 0x3151;
pub const AKKO_5108B_PID: u16 = 0x4003;

// Verified yc300_5108_white opcodes (Akko 5108B, device ID 0x047C, FW v3.00).
// Confirmed directly against official Akko Cloud Driver yc300 class + live GET probes.
// Bootloader / firmware flashing opcodes (e.g. 0x7F) are intentionally omitted.
pub mod cmd {
    pub const SET_RESET: u8 = 0x02;
    pub const SET_REPORT: u8 = 0x04;
    pub const SET_PROFILE: u8 = 0x05;
    pub const SET_KBOPTION: u8 = 0x06;
    pub const SET_LEDPARAM: u8 = 0x07;
    pub const SET_SLEDPARAM: u8 = 0x08;
    pub const SET_KEYMATRIX: u8 = 0x09;
    pub const SET_MACRO: u8 = 0x0B;
    pub const SET_USERPIC: u8 = 0x0C;
    pub const SET_AUDIO: u8 = 0x0D;
    pub const SET_FN: u8 = 0x10;
    pub const SET_DEBOUNCE: u8 = 0x11;
    pub const SET_SLEEPTIME: u8 = 0x12;

    pub const GET_REV: u8 = 0x80;
    pub const GET_REPORT: u8 = 0x84;
    pub const GET_PROFILE: u8 = 0x85;
    pub const GET_KBOPTION: u8 = 0x86;
    pub const GET_LEDPARAM: u8 = 0x87;
    pub const GET_SLEDPARAM: u8 = 0x88;
    pub const GET_KEYMATRIX: u8 = 0x89;
    pub const GET_MACRO: u8 = 0x8B;
    pub const GET_USERPIC: u8 = 0x8C;
    pub const GET_USB_VERSION: u8 = 0x8F;
    pub const GET_FN: u8 = 0x90;
    pub const GET_DEBOUNCE: u8 = 0x91;
    pub const GET_SLEEPTIME: u8 = 0x92;
}

pub const KEY_COUNT_SLOTS: usize = 114;
pub const USERPIC_PAGE_COUNT: usize = 7;
pub const USERPIC_CHUNK_BYTES: usize = 56;
pub const MAX_PROFILE: u8 = 3;
pub const MAX_LAYER: u8 = 3;
pub const MAX_MACRO_INDEX: u8 = 15;
pub const MAX_MACRO_BYTES: usize = 256;
pub const LED_SPEED_MAX: u8 = 4;
pub const LED_BRIGHTNESS_MAX: u8 = 4;
pub const DAZZLE_ON: u8 = 8;
pub const DAZZLE_OFF: u8 = 7;
pub const USERPIC_MODE: u8 = 13;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChecksumType {
    Bit7,
    Bit8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AkkoLedParams {
    pub mode: u8,
    pub speed: u8,
    pub brightness: u8,
    pub direction: u8,
    pub dazzle: bool,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub userpic_slot: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AkkoSleepTimes {
    pub idle_24g_sec: u16,
    pub idle_bt_sec: u16,
    pub deep_24g_sec: u16,
    pub deep_bt_sec: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeyBinding {
    pub index: u8,
    pub config_type: u8,
    pub b1: u8,
    pub b2: u8,
    pub b3: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RgbColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MacroEvent {
    pub keycode: u8,
    pub is_down: bool,
    pub delay_ms: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MacroDefinition {
    pub index: u8,
    pub repeat_count: u16,
    pub events: Vec<MacroEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AkkoKbOptions {
    pub win_lock: bool,
    pub wasd_swap: bool,
    pub led_off: bool,
    pub side_led_off: bool,
    pub raw_b2: u8,
    pub raw_b3: u8,
    pub raw_b4: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AkkoStatus {
    pub connected: bool,
    pub product: String,
    pub vid: u16,
    pub pid: u16,
    pub device_id: u16,
    pub firmware_version: String,
    pub protocol_family: String,
    pub connection_type: String,
    pub active_profile: u8,
    pub debounce_ms: u8,
    pub polling_rate_hz: u16,
    pub options: AkkoKbOptions,
    pub led: AkkoLedParams,
    pub side_led: AkkoLedParams,
    pub sleep: AkkoSleepTimes,
    pub error: Option<String>,
}

pub fn build_feature_packet(cmd_byte: u8, params: &[u8], checksum: ChecksumType) -> [u8; 65] {
    let mut pkt = [0u8; 65];
    let payload = &mut pkt[1..65];
    payload[0] = cmd_byte;
    let max_copy = payload.len().saturating_sub(1);
    let len = params.len().min(max_copy);
    payload[1..1 + len].copy_from_slice(&params[..len]);
    match checksum {
        ChecksumType::Bit7 => {
            let sum: u32 = payload[..7].iter().map(|&b| b as u32).sum();
            payload[7] = (255 - (sum & 0xFF)) as u8;
        }
        ChecksumType::Bit8 => {
            let sum: u32 = payload[..8].iter().map(|&b| b as u32).sum();
            payload[8] = (255 - (sum & 0xFF)) as u8;
        }
    }
    pkt
}

pub fn decode_usb_version(resp: &[u8; 64]) -> (u16, String) {
    let device_id = u16::from_le_bytes([resp[1], resp[2]]);
    let fw = if resp[6] != 0 || resp[7] != 0 {
        format!("v{}.{:02}", resp[6], resp[7])
    } else {
        String::new()
    };
    (device_id, fw)
}

pub fn decode_rev(resp: &[u8; 64]) -> String {
    format!("v{}.{:02}", resp[2], resp[1])
}

pub fn decode_report_rate(resp: &[u8; 64]) -> u16 {
    match resp[2] {
        1 => 1000,
        2 => 500,
        4 => 250,
        8 => 125,
        _ => 1000,
    }
}

pub fn encode_report_rate(profile: u8, hz: u16) -> Result<[u8; 65], String> {
    let code = match hz {
        1000 => 1u8,
        500 => 2,
        250 => 4,
        125 => 8,
        _ => return Err("键盘回报率仅支持 125 / 250 / 500 / 1000 Hz".to_string()),
    };
    Ok(build_feature_packet(
        cmd::SET_REPORT,
        &[profile.min(MAX_PROFILE), code],
        ChecksumType::Bit7,
    ))
}

pub fn decode_kb_options(resp: &[u8; 64]) -> AkkoKbOptions {
    let b2 = resp[2];
    AkkoKbOptions {
        win_lock: (b2 & 0x01) != 0,
        wasd_swap: (b2 & 0x08) != 0,
        led_off: (b2 & 0x10) != 0,
        side_led_off: (b2 & 0x20) != 0,
        raw_b2: b2,
        raw_b3: resp[3],
        raw_b4: resp[4],
    }
}

pub fn encode_kb_options(profile: u8, opts: &AkkoKbOptions) -> [u8; 65] {
    let mut b2 = opts.raw_b2 & !(0x01 | 0x08 | 0x10 | 0x20);
    if opts.win_lock {
        b2 |= 0x01;
    }
    if opts.wasd_swap {
        b2 |= 0x08;
    }
    if opts.led_off {
        b2 |= 0x10;
    }
    if opts.side_led_off {
        b2 |= 0x20;
    }
    build_feature_packet(
        cmd::SET_KBOPTION,
        &[profile.min(MAX_PROFILE), b2, opts.raw_b3, opts.raw_b4],
        ChecksumType::Bit7,
    )
}

pub fn encode_audio_viz_packet(bands: &[u8; 32]) -> [u8; 65] {
    let mut pkt = [0u8; 65];
    let payload = &mut pkt[1..65];
    payload[0] = cmd::SET_AUDIO;
    payload[7] = (255u16 - cmd::SET_AUDIO as u16) as u8;
    for (i, &val) in bands.iter().enumerate() {
        payload[8 + i] = val.min(6);
    }
    pkt
}

pub fn decode_led_params(resp: &[u8; 64], is_side: bool) -> AkkoLedParams {
    let mode = resp[1];
    let raw_speed = resp[2].min(LED_SPEED_MAX);
    let speed = if is_side {
        raw_speed
    } else {
        LED_SPEED_MAX.saturating_sub(raw_speed)
    };
    let brightness = resp[3].min(LED_BRIGHTNESS_MAX);
    let option = resp[4];
    let direction = option >> 4;
    let dazzle = (option & 0x0F) == DAZZLE_ON;
    let userpic_slot = if mode == USERPIC_MODE {
        direction.min(3)
    } else {
        0
    };
    AkkoLedParams {
        mode,
        speed,
        brightness,
        direction,
        dazzle,
        r: resp[5],
        g: resp[6],
        b: resp[7],
        userpic_slot,
    }
}

pub fn encode_led_params(params: &AkkoLedParams, is_side: bool) -> [u8; 65] {
    let cmd_byte = if is_side {
        cmd::SET_SLEDPARAM
    } else {
        cmd::SET_LEDPARAM
    };
    let speed_clamped = params.speed.min(LED_SPEED_MAX);
    let wire_speed = if is_side {
        speed_clamped
    } else {
        LED_SPEED_MAX.saturating_sub(speed_clamped)
    };
    let brightness = params.brightness.min(LED_BRIGHTNESS_MAX);
    let (option, r, g, b) = if !is_side && params.mode == USERPIC_MODE {
        ((params.userpic_slot.min(3)) << 4, 0u8, 200u8, 200u8)
    } else {
        let low = if params.dazzle { DAZZLE_ON } else { DAZZLE_OFF };
        let high = (params.direction & 0x0F) << 4;
        (high | low, params.r, params.g, params.b)
    };
    build_feature_packet(
        cmd_byte,
        &[params.mode, wire_speed, brightness, option, r, g, b],
        ChecksumType::Bit8,
    )
}

pub fn decode_sleep_times(resp: &[u8; 64]) -> AkkoSleepTimes {
    AkkoSleepTimes {
        idle_24g_sec: u16::from_le_bytes([resp[1], resp[2]]),
        idle_bt_sec: u16::from_le_bytes([resp[3], resp[4]]),
        deep_24g_sec: u16::from_le_bytes([resp[5], resp[6]]),
        deep_bt_sec: u16::from_le_bytes([resp[7], resp[8]]),
    }
}

pub fn encode_sleep_times(sleep: &AkkoSleepTimes) -> [u8; 65] {
    let mut pkt = [0u8; 65];
    let p = &mut pkt[1..65];
    p[0] = cmd::SET_SLEEPTIME;
    let i24 = sleep.idle_24g_sec.to_le_bytes();
    let ibt = sleep.idle_bt_sec.to_le_bytes();
    let d24 = sleep.deep_24g_sec.to_le_bytes();
    let dbt = sleep.deep_bt_sec.to_le_bytes();
    p[1..3].copy_from_slice(&i24);
    p[3..5].copy_from_slice(&ibt);
    p[5..7].copy_from_slice(&d24);
    p[7..9].copy_from_slice(&dbt);
    pkt
}

pub fn decode_keymatrix_pages(pages: &[[u8; 64]; 8]) -> Vec<KeyBinding> {
    let mut bindings = Vec::with_capacity(KEY_COUNT_SLOTS);
    for page in pages {
        for slot in 0..16 {
            if bindings.len() >= KEY_COUNT_SLOTS {
                break;
            }
            let base = slot * 4;
            let index = bindings.len() as u8;
            bindings.push(KeyBinding {
                index,
                config_type: page[base],
                b1: page[base + 1],
                b2: page[base + 2],
                b3: page[base + 3],
            });
        }
    }
    bindings
}

pub fn encode_set_keymatrix(
    profile: u8,
    key_index: u8,
    layer: u8,
    enabled: bool,
    raw: [u8; 4],
) -> Result<[u8; 65], String> {
    if profile > MAX_PROFILE {
        return Err(format!("配置编号超出范围 (0-{MAX_PROFILE})"));
    }
    if key_index as usize >= KEY_COUNT_SLOTS {
        return Err(format!("键位索引超出范围 (0-{})", KEY_COUNT_SLOTS - 1));
    }
    if layer > MAX_LAYER {
        return Err(format!("层编号超出范围 (0-{MAX_LAYER})"));
    }
    let params = [
        profile,
        key_index,
        0,
        0,
        u8::from(enabled),
        layer,
        0,
        raw[0],
        raw[1],
        raw[2],
        raw[3],
    ];
    Ok(build_feature_packet(
        cmd::SET_KEYMATRIX,
        &params,
        ChecksumType::Bit7,
    ))
}

pub fn encode_set_fn(
    fn_sys: u8,
    profile: u8,
    key_index: u8,
    raw: [u8; 4],
) -> Result<[u8; 65], String> {
    if fn_sys > 1 {
        return Err("Fn 系统层只支持 0 (Win) 或 1 (Mac)".to_string());
    }
    if profile > MAX_PROFILE {
        return Err(format!("配置编号超出范围 (0-{MAX_PROFILE})"));
    }
    if key_index as usize >= KEY_COUNT_SLOTS {
        return Err(format!("键位索引超出范围 (0-{})", KEY_COUNT_SLOTS - 1));
    }
    let params = [
        fn_sys, profile, key_index, 0, 0, 0, 0, raw[0], raw[1], raw[2], raw[3],
    ];
    Ok(build_feature_packet(cmd::SET_FN, &params, ChecksumType::Bit7))
}

pub fn decode_userpic_pages(pages: &[[u8; 64]; USERPIC_PAGE_COUNT]) -> Vec<RgbColor> {
    let total_bytes = KEY_COUNT_SLOTS * 3;
    let mut flat = Vec::with_capacity(total_bytes);
    for page in pages {
        let remaining = total_bytes.saturating_sub(flat.len());
        let take = remaining.min(USERPIC_CHUNK_BYTES);
        flat.extend_from_slice(&page[..take]);
    }
    flat.as_chunks::<3>()
        .0
        .iter()
        .map(|rgb| RgbColor {
            r: rgb[0],
            g: rgb[1],
            b: rgb[2],
        })
        .collect()
}

pub fn encode_userpic_pages(slot: u8, colors: &[RgbColor]) -> Result<Vec<[u8; 65]>, String> {
    if slot > 3 {
        return Err("自定义灯光槽位只支持 0-3".to_string());
    }
    let mut flat = vec![0u8; KEY_COUNT_SLOTS * 3];
    for (idx, c) in colors.iter().take(KEY_COUNT_SLOTS).enumerate() {
        flat[idx * 3] = c.r;
        flat[idx * 3 + 1] = c.g;
        flat[idx * 3 + 2] = c.b;
    }
    let mut packets = Vec::with_capacity(USERPIC_PAGE_COUNT);
    for page in 0..USERPIC_PAGE_COUNT {
        let start = page * USERPIC_CHUNK_BYTES;
        if start >= flat.len() {
            break;
        }
        let end = (start + USERPIC_CHUNK_BYTES).min(flat.len());
        let chunk = &flat[start..end];
        let mut params = vec![0u8; 7 + chunk.len()];
        params[0] = slot;
        let total_len = (flat.len() as u16).to_le_bytes();
        params[1] = total_len[0];
        params[2] = total_len[1];
        params[3] = page as u8;
        params[7..7 + chunk.len()].copy_from_slice(chunk);
        packets.push(build_feature_packet(
            cmd::SET_USERPIC,
            &params,
            ChecksumType::Bit7,
        ));
    }
    Ok(packets)
}

pub fn decode_macro_bytes(index: u8, raw: &[u8]) -> MacroDefinition {
    if raw.len() < 2 {
        return MacroDefinition {
            index,
            repeat_count: 1,
            events: Vec::new(),
        };
    }
    let repeat_raw = u16::from_le_bytes([raw[0], raw[1]]);
    let repeat_count = if repeat_raw == 0 || repeat_raw == 0xFFFF {
        1
    } else {
        repeat_raw
    };
    let mut events = Vec::new();
    let mut pos = 2;
    while pos + 1 < raw.len() {
        let keycode = raw[pos];
        let flag = raw[pos + 1];
        if keycode == 0 || keycode == 0xFF {
            break;
        }
        let is_down = (flag & 0x80) != 0;
        let short_delay = (flag & 0x7F) as u16;
        if short_delay == 0 && pos + 3 < raw.len() {
            let delay_ms = u16::from_le_bytes([raw[pos + 2], raw[pos + 3]]);
            events.push(MacroEvent {
                keycode,
                is_down,
                delay_ms,
            });
            pos += 4;
        } else {
            events.push(MacroEvent {
                keycode,
                is_down,
                delay_ms: short_delay,
            });
            pos += 2;
        }
    }
    MacroDefinition {
        index,
        repeat_count,
        events,
    }
}

pub fn encode_macro_chunks(def: &MacroDefinition) -> Result<Vec<[u8; 65]>, String> {
    if def.index > MAX_MACRO_INDEX {
        return Err(format!(
            "为防止固件栈溢出，宏槽位限制在 0-{MAX_MACRO_INDEX}"
        ));
    }
    let mut bytes = Vec::with_capacity(MAX_MACRO_BYTES);
    let rep = def.repeat_count.max(1).to_le_bytes();
    bytes.extend_from_slice(&rep);
    for ev in &def.events {
        if ev.keycode == 0 || ev.keycode == 0xFF {
            continue;
        }
        let dir = if ev.is_down { 0x80u8 } else { 0x00u8 };
        if (1..=127).contains(&ev.delay_ms) {
            bytes.push(ev.keycode);
            bytes.push(dir | (ev.delay_ms as u8));
        } else {
            let d = ev.delay_ms.to_le_bytes();
            bytes.push(ev.keycode);
            bytes.push(dir);
            bytes.push(d[0]);
            bytes.push(d[1]);
        }
        if bytes.len() > MAX_MACRO_BYTES {
            return Err(format!("宏数据超过固件安全上限 ({MAX_MACRO_BYTES} 字节)"));
        }
    }
    let mut packets = Vec::new();
    let total_chunks = bytes.len().div_ceil(USERPIC_CHUNK_BYTES);
    if total_chunks > 5 {
        return Err("宏分包数量超出固件安全上限".to_string());
    }
    for page in 0..total_chunks {
        let start = page * USERPIC_CHUNK_BYTES;
        let end = (start + USERPIC_CHUNK_BYTES).min(bytes.len());
        let chunk = &bytes[start..end];
        let mut params = vec![0u8; 7 + chunk.len()];
        params[0] = def.index;
        params[1] = page as u8;
        params[2] = chunk.len() as u8;
        params[3] = u8::from(end == bytes.len());
        params[7..7 + chunk.len()].copy_from_slice(chunk);
        packets.push(build_feature_packet(
            cmd::SET_MACRO,
            &params,
            ChecksumType::Bit7,
        ));
    }
    Ok(packets)
}

pub fn find_akko_interface() -> Result<Option<HidDeviceInfo>, String> {
    let devices = enumerate_hid_devices()?;
    let exact = devices.iter().find(|d| {
        d.vid == AKKO_VID && d.pid == AKKO_5108B_PID && d.feat_len == 65
    });
    if let Some(dev) = exact {
        return Ok(Some(dev.clone()));
    }
    let fallback = devices.iter().find(|d| {
        d.vid == AKKO_VID && (d.pid & 0xFF00) == 0x4000 && d.feat_len == 65
    });
    Ok(fallback.cloned())
}

pub fn is_transient_hid_error(err: &str) -> bool {
    err.contains("(错误码 31)")
        || err.contains("(错误码 121)")
        || err.contains("(错误码 170)")
        || err.contains("(错误码 1167)")
        || err.contains("(错误码 23)")
        || err.contains("(错误码 2)")
}

pub struct AkkoDriver {
    handle: FeatureHidHandle,
    info: HidDeviceInfo,
}

impl AkkoDriver {
    pub fn open() -> Result<Self, String> {
        let info = find_akko_interface()?.ok_or_else(|| {
            "未检测到 Akko 5108B 键盘（请确认 USB 有线连接或已切换有线模式）".to_string()
        })?;
        let handle = FeatureHidHandle::open(&info.path)?;
        Ok(Self { handle, info })
    }

    pub fn reconnect(&mut self) -> Result<(), String> {
        let info = find_akko_interface()?.ok_or_else(|| {
            "未检测到 Akko 5108B 键盘（请确认 USB 有线连接或已切换有线模式）".to_string()
        })?;
        self.handle = FeatureHidHandle::open(&info.path)?;
        self.info = info;
        Ok(())
    }

    fn query_echo(&mut self, cmd_byte: u8, params: &[u8]) -> Result<[u8; 64], String> {
        let req = build_feature_packet(cmd_byte, params, ChecksumType::Bit7);
        let backoffs = [60u64, 120, 220, 350];
        let mut last_resp = [0u8; 64];
        let mut last_err = String::new();
        for (attempt, &delay) in backoffs.iter().enumerate() {
            match self.handle.set_feature(&req) {
                Ok(()) => {
                    thread::sleep(Duration::from_millis(45));
                    let mut buf = [0u8; 65];
                    match self.handle.get_feature(&mut buf) {
                        Ok(()) => {
                            last_resp.copy_from_slice(&buf[1..65]);
                            if last_resp[0] == cmd_byte {
                                return Ok(last_resp);
                            }
                            last_err = format!(
                                "读取响应未同步 (期望 0x{cmd_byte:02X}, 收到 0x{:02X})",
                                last_resp[0]
                            );
                        }
                        Err(e) => {
                            last_err = e.clone();
                            if is_transient_hid_error(&e) && attempt + 1 < backoffs.len() {
                                thread::sleep(Duration::from_millis(delay));
                                let _ = self.reconnect();
                                continue;
                            }
                            return Err(e);
                        }
                    }
                }
                Err(e) => {
                    last_err = e.clone();
                    if is_transient_hid_error(&e) && attempt + 1 < backoffs.len() {
                        thread::sleep(Duration::from_millis(delay));
                        let _ = self.reconnect();
                        continue;
                    }
                    return Err(e);
                }
            }
            thread::sleep(Duration::from_millis(delay));
        }
        if last_resp[0] == cmd_byte {
            Ok(last_resp)
        } else if !last_err.is_empty() && last_resp[0] == 0 {
            Err(last_err)
        } else {
            Ok(last_resp)
        }
    }

    fn query_raw(&mut self, cmd_byte: u8, params: &[u8]) -> Result<[u8; 64], String> {
        let req = build_feature_packet(cmd_byte, params, ChecksumType::Bit7);
        let backoffs = [60u64, 120, 220, 350];
        let mut last_err = String::new();
        for (attempt, &delay) in backoffs.iter().enumerate() {
            match self.handle.set_feature(&req) {
                Ok(()) => {
                    thread::sleep(Duration::from_millis(45));
                    let mut buf = [0u8; 65];
                    match self.handle.get_feature(&mut buf) {
                        Ok(()) => {
                            let mut out = [0u8; 64];
                            out.copy_from_slice(&buf[1..65]);
                            return Ok(out);
                        }
                        Err(e) => {
                            last_err = e.clone();
                            if is_transient_hid_error(&e) && attempt + 1 < backoffs.len() {
                                thread::sleep(Duration::from_millis(delay));
                                let _ = self.reconnect();
                                continue;
                            }
                            return Err(e);
                        }
                    }
                }
                Err(e) => {
                    last_err = e.clone();
                    if is_transient_hid_error(&e) && attempt + 1 < backoffs.len() {
                        thread::sleep(Duration::from_millis(delay));
                        let _ = self.reconnect();
                        continue;
                    }
                    return Err(e);
                }
            }
        }
        Err(last_err)
    }

    fn send_packet_resilient(&mut self, pkt: &[u8; 65], settle_ms: u64) -> Result<(), String> {
        let backoffs = [80u64, 150, 240, 360, 500];
        let mut last_err = String::new();
        for (attempt, &delay) in backoffs.iter().enumerate() {
            match self.handle.set_feature(pkt) {
                Ok(()) => {
                    if settle_ms > 0 {
                        thread::sleep(Duration::from_millis(settle_ms));
                    }
                    return Ok(());
                }
                Err(e) => {
                    last_err = e.clone();
                    if is_transient_hid_error(&e) && attempt + 1 < backoffs.len() {
                        thread::sleep(Duration::from_millis(delay));
                        let _ = self.reconnect();
                        continue;
                    }
                    return Err(e);
                }
            }
        }
        Err(last_err)
    }

    pub fn read_status(&mut self) -> Result<AkkoStatus, String> {
        let usb_ver = self.query_echo(cmd::GET_USB_VERSION, &[])?;
        let (device_id, fw_usb) = decode_usb_version(&usb_ver);
        let rev = self.query_echo(cmd::GET_REV, &[])?;
        let firmware_version = if !fw_usb.is_empty() {
            fw_usb
        } else {
            decode_rev(&rev)
        };
        let profile_resp = self.query_echo(cmd::GET_PROFILE, &[])?;
        let active_profile = profile_resp[1].min(MAX_PROFILE);
        let debounce_resp = self.query_echo(cmd::GET_DEBOUNCE, &[])?;
        let report_resp = self
            .query_echo(cmd::GET_REPORT, &[active_profile])
            .unwrap_or([0u8; 64]);
        let options_resp = self
            .query_echo(cmd::GET_KBOPTION, &[active_profile])
            .unwrap_or([0u8; 64]);
        let led_resp = self.query_echo(cmd::GET_LEDPARAM, &[])?;
        let sled_resp = self.query_echo(cmd::GET_SLEDPARAM, &[])?;
        let sleep_resp = self.query_echo(cmd::GET_SLEEPTIME, &[])?;

        Ok(AkkoStatus {
            connected: true,
            product: if self.info.product.is_empty() {
                "Akko 5108B".to_string()
            } else {
                self.info.product.clone()
            },
            vid: self.info.vid,
            pid: self.info.pid,
            device_id,
            firmware_version,
            protocol_family: "YiChip v3".to_string(),
            connection_type: "USB 有线".to_string(),
            active_profile,
            debounce_ms: debounce_resp[2],
            polling_rate_hz: decode_report_rate(&report_resp),
            options: decode_kb_options(&options_resp),
            led: decode_led_params(&led_resp, false),
            side_led: decode_led_params(&sled_resp, true),
            sleep: decode_sleep_times(&sleep_resp),
            error: None,
        })
    }

    /// Write-only LED setter with resilient backoff (avoids hammering MCU with immediate GETs).
    pub fn set_led_fast(&mut self, params: &AkkoLedParams) -> Result<(), String> {
        let pkt = encode_led_params(params, false);
        self.send_packet_resilient(&pkt, 35)
    }

    pub fn set_side_led_fast(&mut self, params: &AkkoLedParams) -> Result<(), String> {
        let pkt = encode_led_params(params, true);
        self.send_packet_resilient(&pkt, 35)
    }

    pub fn set_profile_fast(&mut self, profile: u8) -> Result<(), String> {
        if profile > MAX_PROFILE {
            return Err(format!("配置编号超出范围 (0-{MAX_PROFILE})"));
        }
        let pkt = build_feature_packet(cmd::SET_PROFILE, &[profile], ChecksumType::Bit7);
        self.send_packet_resilient(&pkt, 60)
    }

    pub fn set_debounce_fast(&mut self, debounce_ms: u8) -> Result<(), String> {
        let pkt = build_feature_packet(
            cmd::SET_DEBOUNCE,
            &[0, debounce_ms.min(50)],
            ChecksumType::Bit7,
        );
        self.send_packet_resilient(&pkt, 40)
    }

    pub fn set_report_rate_fast(&mut self, profile: u8, hz: u16) -> Result<(), String> {
        let pkt = encode_report_rate(profile, hz)?;
        self.send_packet_resilient(&pkt, 40)
    }

    pub fn set_kb_options_fast(
        &mut self,
        profile: u8,
        opts: &AkkoKbOptions,
    ) -> Result<(), String> {
        let pkt = encode_kb_options(profile, opts);
        self.send_packet_resilient(&pkt, 45)
    }

    pub fn factory_reset(&mut self) -> Result<(), String> {
        let pkt = build_feature_packet(cmd::SET_RESET, &[], ChecksumType::Bit7);
        self.send_packet_resilient(&pkt, 300)
    }

    pub fn send_audio_bands(&mut self, bands: &[u8; 32]) -> Result<(), String> {
        let pkt = encode_audio_viz_packet(bands);
        self.handle.set_feature(&pkt)
    }

    pub fn set_sleep_fast(&mut self, sleep: &AkkoSleepTimes) -> Result<(), String> {
        let pkt = encode_sleep_times(sleep);
        self.send_packet_resilient(&pkt, 60)
    }

    pub fn read_keymap(&mut self, profile: u8) -> Result<Vec<KeyBinding>, String> {
        if profile > MAX_PROFILE {
            return Err(format!("配置编号超出范围 (0-{MAX_PROFILE})"));
        }
        let mut pages = [[0u8; 64]; 8];
        for (page, slot) in pages.iter_mut().enumerate() {
            *slot = self.query_raw(cmd::GET_KEYMATRIX, &[profile, page as u8])?;
        }
        Ok(decode_keymatrix_pages(&pages))
    }

    pub fn set_key(
        &mut self,
        profile: u8,
        key_index: u8,
        layer: u8,
        raw: [u8; 4],
    ) -> Result<(), String> {
        let enabled = raw != [0, 0, 0, 0];
        let pkt = encode_set_keymatrix(profile, key_index, layer, enabled, raw)?;
        self.send_packet_resilient(&pkt, 60)
    }

    pub fn read_fn_layer(&mut self, fn_sys: u8, profile: u8) -> Result<Vec<KeyBinding>, String> {
        if fn_sys > 1 || profile > MAX_PROFILE {
            return Err("Fn 层参数超出范围".to_string());
        }
        let mut pages = [[0u8; 64]; 8];
        for (page, slot) in pages.iter_mut().enumerate() {
            *slot = self.query_raw(cmd::GET_FN, &[fn_sys, profile, page as u8])?;
        }
        Ok(decode_keymatrix_pages(&pages))
    }

    pub fn set_fn_key(
        &mut self,
        fn_sys: u8,
        profile: u8,
        key_index: u8,
        raw: [u8; 4],
    ) -> Result<(), String> {
        let pkt = encode_set_fn(fn_sys, profile, key_index, raw)?;
        self.send_packet_resilient(&pkt, 60)
    }

    pub fn read_userpic(&mut self, slot: u8) -> Result<Vec<RgbColor>, String> {
        if slot > 3 {
            return Err("自定义灯光槽位只支持 0-3".to_string());
        }
        let mut pages = [[0u8; 64]; USERPIC_PAGE_COUNT];
        for (page, dest) in pages.iter_mut().enumerate() {
            *dest = self.query_raw(cmd::GET_USERPIC, &[slot, page as u8])?;
        }
        Ok(decode_userpic_pages(&pages))
    }

    pub fn set_userpic(&mut self, slot: u8, colors: &[RgbColor]) -> Result<(), String> {
        let packets = encode_userpic_pages(slot, colors)?;
        for pkt in &packets {
            self.send_packet_resilient(pkt, 40)?;
        }
        Ok(())
    }

    pub fn read_macro(&mut self, index: u8) -> Result<MacroDefinition, String> {
        if index > MAX_MACRO_INDEX {
            return Err(format!("宏槽位限制在 0-{MAX_MACRO_INDEX}"));
        }
        let mut raw = Vec::with_capacity(USERPIC_CHUNK_BYTES * 4);
        for page in 0..4u8 {
            let resp = self.query_raw(cmd::GET_MACRO, &[index, page])?;
            raw.extend_from_slice(&resp[..USERPIC_CHUNK_BYTES]);
        }
        Ok(decode_macro_bytes(index, &raw))
    }

    pub fn set_macro(&mut self, def: &MacroDefinition) -> Result<(), String> {
        let packets = encode_macro_chunks(def)?;
        for pkt in &packets {
            self.send_packet_resilient(pkt, 45)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checksum_matches_live_5108b_captures() {
        let pkt = build_feature_packet(cmd::GET_USB_VERSION, &[], ChecksumType::Bit7);
        assert_eq!(pkt[0], 0x00);
        assert_eq!(pkt[1], 0x8F);
        assert_eq!(pkt[8], 0x70);

        let led_pkt = build_feature_packet(cmd::GET_LEDPARAM, &[], ChecksumType::Bit7);
        assert_eq!(led_pkt[8], 0x78);

        let rate_pkt = encode_report_rate(0, 500).unwrap();
        assert_eq!(rate_pkt[1], cmd::SET_REPORT);
        assert_eq!(rate_pkt[3], 2);

        let mut opt_resp = [0u8; 64];
        opt_resp[2] = 0x01 | 0x08 | 0x10;
        let opts = decode_kb_options(&opt_resp);
        assert!(opts.win_lock && opts.wasd_swap && opts.led_off && !opts.side_led_off);
        let opt_pkt = encode_kb_options(1, &opts);
        assert_eq!(opt_pkt[1], cmd::SET_KBOPTION);
        assert_eq!(opt_pkt[2], 1);
        assert_eq!(opt_pkt[3], 0x19);

        let bands = [7u8; 32];
        let aud = encode_audio_viz_packet(&bands);
        assert_eq!(aud[1], cmd::SET_AUDIO);
        assert_eq!(aud[8], 255 - cmd::SET_AUDIO);
        assert_eq!(aud[9], 6);
        assert_eq!(aud[40], 6);
    }

    #[test]
    fn decode_live_led_and_sleep_captures() {
        let mut led = [0u8; 64];
        led[..8].copy_from_slice(&[0x87, 0x01, 0x04, 0x04, 0x07, 0xFA, 0xFF, 0xFA]);
        let parsed = decode_led_params(&led, false);
        assert_eq!(parsed.mode, 1);
        assert_eq!(parsed.speed, 0); // main LED speed is inverted (4 - 4)
        assert_eq!(parsed.brightness, 4);
        assert!(!parsed.dazzle);
        assert_eq!((parsed.r, parsed.g, parsed.b), (0xFA, 0xFF, 0xFA));

        let mut sled = [0u8; 64];
        sled[..8].copy_from_slice(&[0x88, 0x01, 0x03, 0x04, 0x08, 0xFF, 0xFF, 0xFF]);
        let parsed_side = decode_led_params(&sled, true);
        assert_eq!(parsed_side.speed, 3); // side LED speed not inverted
        assert!(parsed_side.dazzle);

        let mut sleep = [0u8; 64];
        sleep[..9].copy_from_slice(&[0x92, 0x78, 0x00, 0x78, 0x00, 0x84, 0x03, 0x58, 0x02]);
        let s = decode_sleep_times(&sleep);
        assert_eq!(s.idle_24g_sec, 120);
        assert_eq!(s.idle_bt_sec, 120);
        assert_eq!(s.deep_24g_sec, 900);
        assert_eq!(s.deep_bt_sec, 600);
    }

    #[test]
    fn macro_bounds_prevent_mcu_stack_overflow() {
        let bad = MacroDefinition {
            index: 16,
            repeat_count: 1,
            events: vec![MacroEvent {
                keycode: 0x04,
                is_down: true,
                delay_ms: 20,
            }],
        };
        assert!(encode_macro_chunks(&bad).is_err());

        let ok = MacroDefinition {
            index: 0,
            repeat_count: 1,
            events: vec![
                MacroEvent {
                    keycode: 0x04,
                    is_down: true,
                    delay_ms: 25,
                },
                MacroEvent {
                    keycode: 0x04,
                    is_down: false,
                    delay_ms: 200,
                },
            ],
        };
        let chunks = encode_macro_chunks(&ok).unwrap();
        assert_eq!(chunks.len(), 1);
    }

    #[test]
    fn keymatrix_decode_matches_live_page0() {
        let mut pages = [[0u8; 64]; 8];
        pages[0][0..4].copy_from_slice(&[0x00, 0x00, 0x29, 0x00]); // Esc
        pages[0][4..8].copy_from_slice(&[0x00, 0x00, 0x35, 0x00]); // `
        let decoded = decode_keymatrix_pages(&pages);
        assert_eq!(decoded.len(), KEY_COUNT_SLOTS);
        assert_eq!(decoded[0].b2, 0x29);
        assert_eq!(decoded[1].b2, 0x35);
    }

    #[test]
    fn detects_transient_usb_stall_errors() {
        assert!(is_transient_hid_error("HidD_SetFeature 失败 (错误码 31)"));
        assert!(is_transient_hid_error("HidD_GetFeature 失败 (错误码 121)"));
        assert!(!is_transient_hid_error("参数超出范围"));
    }
}
