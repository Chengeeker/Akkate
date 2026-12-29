use crate::hid::{enumerate_hid_devices, HidDeviceInfo, IoHidHandle};
use serde::{Deserialize, Serialize};
use std::thread;
use std::time::Duration;

pub const HECATE_VID: u16 = 0x320F;
pub const G3M_PRO_WIRED_PID: u16 = 0x706B;
pub const G3M_PRO_RECEIVER_PID: u16 = 0x706E;
pub const G3M_PRO_USAGE_PAGE: u16 = 0xFF1C;
pub const G3M_PRO_USAGE: u16 = 0x0092;
pub const G3M_PRO_REPORT_ID: u8 = 4;
pub const G3M_PRO_REPORT_LEN: usize = 63;

pub mod read_cmd {
    pub const ONLINE: u8 = 0xAA;
    pub const BEGIN: u8 = 0x01;
    pub const END: u8 = 0x02;
    pub const HEADER: u8 = 0x03;
    pub const PROFILE: u8 = 0x05;
    pub const KEY_MAPPING: u8 = 0x07;
    pub const BATTERY: u8 = 0x1A;
}

pub mod write_cmd {
    pub const PROFILE: u8 = 0x06;
    pub const KEY_MAPPING_PERSISTENT: u8 = 0x09;
    pub const KEY_MAPPING_LIVE: u8 = 0x0B;
    pub const ACTIVE_STAGE: u8 = 0x28;
    pub const POLLING_RATE: u8 = 0x29;
}

const DATA_OFFSET: usize = 7;
const MAX_CHUNK_LEN: usize = G3M_PRO_REPORT_LEN - DATA_OFFSET; // 56
const HEADER_LEN: usize = 34;
const HEADER_CHUNK: usize = 24;
const PROFILE_LEN: usize = 84;
const PROFILE_STRIDE: usize = 86;
const MAX_DPI: u16 = 26_000;
const RATE_OFFSET: usize = 11;
const ACTIVE_STAGE_OFFSET: usize = 12;
const ANGLE_SNAPPING_OFFSET: usize = 78;
const DEBOUNCE_OFFSET: usize = 79;
const LIFT_OFFSET: usize = 80;
const RIPPLE_OFFSET: usize = 82;
const REPLY_TIMEOUT_MS: u32 = 1200;

pub const POLLING_RATES: [u16; 4] = [125, 250, 500, 1000];
const REPORTED_POLLING_RATES: [u16; 5] = [125, 250, 500, 1000, 2000];
pub const DEBOUNCE_OPTIONS: [u8; 5] = [4, 6, 8, 10, 12];
pub const LIFT_OPTIONS: [&str; 3] = ["Low", "Medium", "High"];

fn stage_offset(slot: usize) -> usize {
    14 + slot * 9
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DpiStage {
    pub slot: u8,
    pub enabled: bool,
    pub dpi: u16,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct G3mProSettings {
    pub sensor_id: u16,
    pub dpi_base: u16,
    pub dpi_step: u8,
    pub active_slot: u8,
    pub active_dpi: u16,
    pub stages: Vec<DpiStage>,
    pub polling_rate_hz: u16,
    pub debounce_ms: Option<u8>,
    pub lift_off_distance: Option<String>,
    pub angle_snapping: bool,
    pub ripple_control: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct G3mProBattery {
    pub percent: u8,
    pub state: String, // "Charging" | "Full" | "Discharging" | "Unknown"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct G3mProStatus {
    pub connected: bool,
    pub product: String,
    pub vid: u16,
    pub pid: u16,
    pub wired: bool,
    pub connection_type: String,
    pub battery: Option<G3mProBattery>,
    pub settings: Option<G3mProSettings>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct G3mButtonSlot {
    pub slot: u8,
    pub name: String,
    pub raw: [u8; 3],
    pub kind: String, // "empty" | "mouse" | "dpi_cycle" | "keyboard" | "unknown"
    pub label: String,
}

const G3M_SLOT_NAMES: [&str; 6] = [
    "左键",
    "中键（滚轮）",
    "右键",
    "前进侧键",
    "后退侧键",
    "DPI 切换键",
];

pub fn describe_g3m_key_action(raw: [u8; 3]) -> (String, String) {
    match raw[0] {
        0x00 => ("empty".to_string(), "未分配".to_string()),
        0x10 => {
            let label = match raw[1] {
                0x01 => "鼠标左键",
                0x02 => "鼠标右键",
                0x04 => "鼠标中键",
                0x08 => "鼠标后退",
                0x10 => "鼠标前进",
                _ => return ("mouse".to_string(), format!("鼠标键 (0x{:02X})", raw[1])),
            };
            ("mouse".to_string(), label.to_string())
        }
        0x13 if raw[1] == 0x03 && raw[2] == 0x00 => ("dpi_cycle".to_string(), "DPI 循环".to_string()),
        0x20 => {
            let mut mods = Vec::new();
            if raw[1] & 0x01 != 0 {
                mods.push("Ctrl");
            }
            if raw[1] & 0x02 != 0 {
                mods.push("Shift");
            }
            if raw[1] & 0x04 != 0 {
                mods.push("Alt");
            }
            if raw[1] & 0x08 != 0 {
                mods.push("Win");
            }
            let key_label = match raw[2] {
                0x04..=0x1d => ((b'A' + (raw[2] - 0x04)) as char).to_string(),
                0x1e..=0x26 => ((b'1' + (raw[2] - 0x1e)) as char).to_string(),
                0x27 => "0".to_string(),
                0x28 => "Enter".to_string(),
                0x29 => "Esc".to_string(),
                0x2a => "Backspace".to_string(),
                0x2b => "Tab".to_string(),
                0x2c => "Space".to_string(),
                0x3a..=0x45 => format!("F{}", raw[2] - 0x3a + 1),
                0x4f => "→".to_string(),
                0x50 => "←".to_string(),
                0x51 => "↓".to_string(),
                0x52 => "↑".to_string(),
                c => format!("HID 0x{c:02X}"),
            };
            let full = if mods.is_empty() {
                key_label
            } else {
                format!("{}+{key_label}", mods.join("+"))
            };
            ("keyboard".to_string(), full)
        }
        _ => (
            "unknown".to_string(),
            format!("未知 ({:02X} {:02X} {:02X})", raw[0], raw[1], raw[2]),
        ),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum G3mProEdit {
    Dpi { slot: u8, dpi: u16 },
    Color { slot: u8, color: String },
    StageEnabled { slot: u8, enabled: bool },
    ActiveStage { slot: u8 },
    PollingRate { rate: u16 },
    Debounce { milliseconds: u8 },
    LiftOff { level: String },
    AngleSnapping { enabled: bool },
    RippleControl { enabled: bool },
}

pub fn encode_report(
    command: u8,
    length: usize,
    offset: u16,
    payload: &[u8],
) -> Result<[u8; 64], String> {
    if length > MAX_CHUNK_LEN || payload.len() > MAX_CHUNK_LEN {
        return Err("G3M PRO 报告分片长度超出范围".to_string());
    }
    let mut report = [0u8; G3M_PRO_REPORT_LEN];
    report[2] = command;
    report[3] = length as u8;
    report[4..6].copy_from_slice(&offset.to_le_bytes());
    if !payload.is_empty() {
        report[DATA_OFFSET..DATA_OFFSET + payload.len()].copy_from_slice(payload);
    }
    let sum: u16 = report.iter().map(|&b| b as u16).sum();
    report[0..2].copy_from_slice(&sum.to_le_bytes());

    let mut wire = [0u8; 64];
    wire[0] = G3M_PRO_REPORT_ID;
    wire[1..64].copy_from_slice(&report);
    Ok(wire)
}

pub fn decode_reply(
    reply: &[u8; 63],
    request: &[u8; 63],
    is_write: bool,
) -> Result<Option<[u8; MAX_CHUNK_LEN]>, String> {
    if reply[2] == 0xFF {
        return Err("G3M PRO 拒绝了该指令".to_string());
    }
    if reply[2] != request[2] || reply[3] != request[3] || reply[4..6] != request[4..6] {
        return Ok(None);
    }
    let status = reply[6];
    if status == 0xFE || status == 0xFF {
        return Err(format!("G3M PRO 返回指令错误 (0x{status:02X})"));
    }
    if status != 0 {
        return Ok(None);
    }
    let req_sum = u16::from_le_bytes([request[0], request[1]]);
    let rep_sum = u16::from_le_bytes([reply[0], reply[1]]);
    let payload_sum: u16 = reply[2..].iter().map(|&b| b as u16).sum();
    if rep_sum != req_sum && (!is_write || rep_sum != payload_sum) {
        return Ok(None);
    }
    let mut data = [0u8; MAX_CHUNK_LEN];
    data.copy_from_slice(&reply[DATA_OFFSET..G3M_PRO_REPORT_LEN]);
    Ok(Some(data))
}

pub fn parse_chunk_length(header: &[u8; HEADER_LEN]) -> Result<usize, String> {
    let len = header[6] as usize;
    if len == 0 || len > MAX_CHUNK_LEN {
        return Err(format!("无效的 G3M PRO 分片大小: {len}"));
    }
    Ok(len)
}

pub fn decode_header_and_profile(
    header: &[u8; HEADER_LEN],
    profile: &[u8; PROFILE_LEN],
) -> Result<G3mProSettings, String> {
    let sensor_id = u16::from_le_bytes([header[9], header[10]]);
    if sensor_id != 13205 {
        return Err(format!("不支持的 G3M PRO 传感器 ID: {sensor_id}"));
    }
    let dpi_base = u16::from_le_bytes([header[14], header[15]]);
    let dpi_step = header[11];
    let stage_count = header[12] as usize;
    let active_slot = profile[ACTIVE_STAGE_OFFSET] as usize;
    let rate_idx = profile[RATE_OFFSET] as usize;

    if dpi_base == 0 || dpi_base > MAX_DPI || dpi_step == 0 || stage_count == 0 || stage_count > 7 {
        return Err("无效的 G3M PRO 传感器 DPI 参数".to_string());
    }
    if active_slot >= stage_count || rate_idx >= REPORTED_POLLING_RATES.len() {
        return Err("无效的 G3M PRO 档位或回报率".to_string());
    }

    let mut stages = Vec::with_capacity(stage_count);
    for slot in 0..stage_count {
        let off = stage_offset(slot);
        let enabled = profile[off] != 0;
        let encoded = u16::from_le_bytes([profile[off + 2], profile[off + 3]]);
        let dpi = dpi_base.saturating_add(encoded.saturating_mul(dpi_step as u16));
        let color = format!(
            "#{:02x}{:02x}{:02x}",
            profile[off + 6],
            profile[off + 7],
            profile[off + 8]
        );
        stages.push(DpiStage {
            slot: slot as u8,
            enabled,
            dpi,
            color,
        });
    }

    let active_dpi = stages[active_slot].dpi;
    let debounce_ms = DEBOUNCE_OPTIONS.get(profile[DEBOUNCE_OFFSET] as usize).copied();
    let lift_off_distance = LIFT_OPTIONS
        .get(profile[LIFT_OFFSET] as usize)
        .map(|s| (*s).to_string());

    Ok(G3mProSettings {
        sensor_id,
        dpi_base,
        dpi_step,
        active_slot: active_slot as u8,
        active_dpi,
        stages,
        polling_rate_hz: REPORTED_POLLING_RATES[rate_idx],
        debounce_ms,
        lift_off_distance,
        angle_snapping: profile[ANGLE_SNAPPING_OFFSET] != 0,
        ripple_control: profile[RIPPLE_OFFSET] != 0,
    })
}

pub fn decode_battery(data: &[u8], wired: bool) -> Option<G3mProBattery> {
    if data.len() < 2 || data[0] > 100 {
        return None;
    }
    let percent = data[0];
    let code = data[1];
    let state = if code == 2 || (wired && code == 1) {
        if percent == 100 {
            "Full"
        } else {
            "Charging"
        }
    } else if code == 0 && !wired {
        "Discharging"
    } else {
        "Unknown"
    };
    Some(G3mProBattery {
        percent,
        state: state.to_string(),
    })
}

fn parse_hex_rgb(hex: &str) -> Result<[u8; 3], String> {
    let stripped = hex.trim().strip_prefix('#').unwrap_or(hex.trim());
    if stripped.len() != 6 {
        return Err("颜色格式需为 #RRGGBB".to_string());
    }
    let r = u8::from_str_radix(&stripped[0..2], 16).map_err(|_| "无效的颜色值".to_string())?;
    let g = u8::from_str_radix(&stripped[2..4], 16).map_err(|_| "无效的颜色值".to_string())?;
    let b = u8::from_str_radix(&stripped[4..6], 16).map_err(|_| "无效的颜色值".to_string())?;
    Ok([r, g, b])
}

pub type ProfileUpdate = ([u8; PROFILE_LEN], Option<(u8, u8)>);

pub fn apply_edit(
    profile: &[u8; PROFILE_LEN],
    current: &G3mProSettings,
    edit: &G3mProEdit,
) -> Result<ProfileUpdate, String> {
    let mut updated = *profile;
    let mut runtime = None;

    match edit {
        G3mProEdit::Dpi { slot, dpi } => {
            let s = *slot as usize;
            if s >= current.stages.len() {
                return Err("DPI 档位编号超出范围".to_string());
            }
            if *dpi < current.dpi_base || *dpi > MAX_DPI {
                return Err(format!("DPI 范围需在 {}-{} 之间", current.dpi_base, MAX_DPI));
            }
            let diff = *dpi - current.dpi_base;
            let step = current.dpi_step as u16;
            if !diff.is_multiple_of(step) {
                return Err(format!("DPI 必须按步进 {} 设置", current.dpi_step));
            }
            let encoded = diff / step;
            let off = stage_offset(s);
            updated[off + 2..off + 4].copy_from_slice(&encoded.to_le_bytes());
        }
        G3mProEdit::Color { slot, color } => {
            let s = *slot as usize;
            if s >= current.stages.len() {
                return Err("DPI 档位编号超出范围".to_string());
            }
            let rgb = parse_hex_rgb(color)?;
            let off = stage_offset(s);
            updated[off + 6..off + 9].copy_from_slice(&rgb);
        }
        G3mProEdit::StageEnabled { slot, enabled } => {
            let s = *slot as usize;
            if s >= current.stages.len() {
                return Err("DPI 档位编号超出范围".to_string());
            }
            if !enabled {
                if s == current.active_slot as usize {
                    return Err("不能禁用当前正在使用的 DPI 档位，请先切换到其他档位".to_string());
                }
                let enabled_count = current.stages.iter().filter(|st| st.enabled).count();
                if enabled_count <= 1 {
                    return Err("至少需要保留一个启用的 DPI 档位".to_string());
                }
            }
            updated[stage_offset(s)] = u8::from(*enabled);
        }
        G3mProEdit::ActiveStage { slot } => {
            let s = *slot as usize;
            if s >= current.stages.len() {
                return Err("DPI 档位编号超出范围".to_string());
            }
            if !current.stages[s].enabled {
                return Err("该 DPI 档位尚未启用".to_string());
            }
            updated[ACTIVE_STAGE_OFFSET] = *slot;
            runtime = Some((write_cmd::ACTIVE_STAGE, *slot));
        }
        G3mProEdit::PollingRate { rate } => {
            let idx = POLLING_RATES
                .iter()
                .position(|&r| r == *rate)
                .ok_or_else(|| "仅支持 125 / 250 / 500 / 1000 Hz".to_string())?;
            updated[RATE_OFFSET] = idx as u8;
            runtime = Some((write_cmd::POLLING_RATE, idx as u8));
        }
        G3mProEdit::Debounce { milliseconds } => {
            let idx = DEBOUNCE_OPTIONS
                .iter()
                .position(|&d| d == *milliseconds)
                .ok_or_else(|| "去抖动仅支持 4 / 6 / 8 / 10 / 12 ms".to_string())?;
            updated[DEBOUNCE_OFFSET] = idx as u8;
        }
        G3mProEdit::LiftOff { level } => {
            let idx = LIFT_OPTIONS
                .iter()
                .position(|&l| l.eq_ignore_ascii_case(level))
                .ok_or_else(|| "静默高度仅支持 Low / Medium / High".to_string())?;
            updated[LIFT_OFFSET] = idx as u8;
        }
        G3mProEdit::AngleSnapping { enabled } => {
            updated[ANGLE_SNAPPING_OFFSET] = u8::from(*enabled);
        }
        G3mProEdit::RippleControl { enabled } => {
            updated[RIPPLE_OFFSET] = u8::from(*enabled);
        }
    }

    Ok((updated, runtime))
}

pub fn find_hecate_interface() -> Result<Option<HidDeviceInfo>, String> {
    let devices = enumerate_hid_devices()?;
    // Prefer wired interface if both cable and 2.4G receiver are present.
    let wired = devices.iter().find(|d| {
        d.vid == HECATE_VID
            && d.pid == G3M_PRO_WIRED_PID
            && d.usage_page == G3M_PRO_USAGE_PAGE
            && d.usage == G3M_PRO_USAGE
    });
    if let Some(dev) = wired {
        return Ok(Some(dev.clone()));
    }
    let wireless = devices.iter().find(|d| {
        d.vid == HECATE_VID
            && d.pid == G3M_PRO_RECEIVER_PID
            && d.usage_page == G3M_PRO_USAGE_PAGE
            && d.usage == G3M_PRO_USAGE
    });
    Ok(wireless.cloned())
}

pub struct HecateDriver {
    handle: IoHidHandle,
    info: HidDeviceInfo,
    wired: bool,
}

impl HecateDriver {
    pub fn open() -> Result<Self, String> {
        let info = find_hecate_interface()?.ok_or_else(|| {
            "未检测到 HECATE G3M PRO 鼠标（请确认已插入 USB-C 线或 2.4G 接收器）".to_string()
        })?;
        let wired = info.pid == G3M_PRO_WIRED_PID;
        let handle = IoHidHandle::open(&info.path)?;
        Ok(Self {
            handle,
            info,
            wired,
        })
    }

    fn exchange(&self, wire_req: &[u8; 64], is_write: bool) -> Result<[u8; MAX_CHUNK_LEN], String> {
        self.handle.write_report(wire_req, REPLY_TIMEOUT_MS)?;
        let mut req_63 = [0u8; G3M_PRO_REPORT_LEN];
        req_63.copy_from_slice(&wire_req[1..64]);

        for _ in 0..6 {
            let mut raw = [0u8; 64];
            let n = self.handle.read_report(&mut raw, REPLY_TIMEOUT_MS)?;
            if n < 64 || raw[0] != G3M_PRO_REPORT_ID {
                continue;
            }
            let mut rep_63 = [0u8; G3M_PRO_REPORT_LEN];
            rep_63.copy_from_slice(&raw[1..64]);
            if let Some(data) = decode_reply(&rep_63, &req_63, is_write)? {
                return Ok(data);
            }
        }
        Err("未收到 G3M PRO 的有效响应，请晃动唤醒鼠标后重试".to_string())
    }

    fn with_session<T, F>(&self, op: F) -> Result<T, String>
    where
        F: FnOnce() -> Result<T, String>,
    {
        if !self.wired {
            let req = encode_report(read_cmd::ONLINE, 0, 0, &[])?;
            let data = self.exchange(&req, false)?;
            if data[0] != 0xFF {
                return Err("G3M PRO 处于休眠状态，请轻晃鼠标唤醒后重试".to_string());
            }
        }
        let begin_req = encode_report(read_cmd::BEGIN, 0, 0, &[])?;
        self.exchange(&begin_req, false)?;

        let result = op();

        thread::sleep(Duration::from_millis(10));
        let end_res = encode_report(read_cmd::END, 0, 0, &[])
            .and_then(|req| self.exchange(&req, false));
        match result {
            Ok(val) => {
                end_res?;
                Ok(val)
            }
            Err(e) => Err(e),
        }
    }

    fn read_chunks(
        &self,
        command: u8,
        length: usize,
        offset: u16,
        chunk_len: usize,
    ) -> Result<Vec<u8>, String> {
        let mut out = Vec::with_capacity(length);
        let mut pos = 0usize;
        while pos < length {
            let size = chunk_len.min(length - pos);
            let req = encode_report(command, size, offset + pos as u16, &[])?;
            let data = self.exchange(&req, false)?;
            out.extend_from_slice(&data[..size]);
            pos += size;
        }
        Ok(out)
    }

    fn read_profile_raw(&self) -> Result<([u8; HEADER_LEN], u8, [u8; PROFILE_LEN], usize), String> {
        let hdr_vec = self.read_chunks(read_cmd::HEADER, HEADER_LEN, 0, HEADER_CHUNK)?;
        let mut header = [0u8; HEADER_LEN];
        header.copy_from_slice(&hdr_vec);
        let chunk_len = parse_chunk_length(&header)?;

        let idx_vec = self.read_chunks(read_cmd::PROFILE, 1, 0, chunk_len)?;
        let index = idx_vec[0];
        let base_off = (index as u16).saturating_mul(PROFILE_STRIDE as u16);
        let prof_vec = self.read_chunks(read_cmd::PROFILE, PROFILE_LEN, base_off, chunk_len)?;
        let mut profile = [0u8; PROFILE_LEN];
        profile.copy_from_slice(&prof_vec);
        Ok((header, index, profile, chunk_len))
    }

    pub fn read_status(&self) -> Result<G3mProStatus, String> {
        let (header, _index, profile, _chunk) = self.with_session(|| self.read_profile_raw())?;
        let settings = decode_header_and_profile(&header, &profile)?;
        let battery = self.with_session(|| {
            let req = encode_report(read_cmd::BATTERY, 6, 0, &[])?;
            let data = self.exchange(&req, false)?;
            Ok(decode_battery(&data, self.wired))
        }).unwrap_or(None);

        Ok(G3mProStatus {
            connected: true,
            product: if self.info.product.is_empty() {
                "HECATE G3M PRO".to_string()
            } else {
                self.info.product.clone()
            },
            vid: self.info.vid,
            pid: self.info.pid,
            wired: self.wired,
            connection_type: if self.wired {
                "USB-C 有线".to_string()
            } else {
                "2.4G 无线接收器".to_string()
            },
            battery,
            settings: Some(settings),
            error: None,
        })
    }

    pub fn apply_edits_and_verify(&self, edits: &[G3mProEdit]) -> Result<G3mProStatus, String> {
        if edits.is_empty() {
            return self.read_status();
        }
        let planned = self.with_session(|| {
            let (header, index, profile, chunk_len) = self.read_profile_raw()?;
            let (updated, runtimes) = apply_edits_in_memory(&profile, &header, edits)?;
            if updated == profile && runtimes.is_empty() {
                return Ok(None);
            }
            for (cmd_byte, val) in runtimes {
                let req = encode_report(cmd_byte, 1, 0, &[val])?;
                self.exchange(&req, true)?;
            }
            if updated != profile {
                let base_off = (index as u16).saturating_mul(PROFILE_STRIDE as u16);
                let mut pos = 0usize;
                while pos < updated.len() {
                    let end = (pos + chunk_len).min(updated.len());
                    let req = encode_report(
                        write_cmd::PROFILE,
                        end - pos,
                        base_off + pos as u16,
                        &updated[pos..end],
                    )?;
                    self.exchange(&req, true)?;
                    pos = end;
                }
            }
            Ok(Some((index, updated)))
        })?;

        if let Some((expected_index, expected_profile)) = planned {
            let (_hdr, actual_index, actual_profile, _chunk) =
                self.with_session(|| self.read_profile_raw())?;
            if actual_index != expected_index || actual_profile != expected_profile {
                return Err("G3M PRO 回读校验不一致，请重试或检查连接稳定性".to_string());
            }
        }
        self.read_status()
    }

    pub fn read_buttons(&self) -> Result<Vec<G3mButtonSlot>, String> {
        let (_slots_count, _chunk, table) = self.with_session(|| self.read_keymap_raw())?;
        Ok(parse_button_slots(&table))
    }

    fn read_keymap_raw(&self) -> Result<(usize, usize, Vec<u8>), String> {
        let hdr_vec = self.read_chunks(read_cmd::HEADER, HEADER_LEN, 0, HEADER_CHUNK)?;
        let mut header = [0u8; HEADER_LEN];
        header.copy_from_slice(&hdr_vec);
        let chunk_len = parse_chunk_length(&header)?;
        let slots = header[5] as usize;
        if slots == 0 || slots > 170 {
            return Err(format!("设备返回了无效的按键槽位数量: {slots}"));
        }
        let table = self.read_chunks(read_cmd::KEY_MAPPING, slots * 3, 0, chunk_len)?;
        Ok((slots, chunk_len, table))
    }

    fn write_keymap_chunks(
        &self,
        cmd_byte: u8,
        data: &[u8],
        chunk_len: usize,
    ) -> Result<(), String> {
        let mut pos = 0usize;
        while pos < data.len() {
            let end = (pos + chunk_len).min(data.len());
            let req = encode_report(cmd_byte, end - pos, pos as u16, &data[pos..end])?;
            self.exchange(&req, true)?;
            pos = end;
        }
        Ok(())
    }

    pub fn set_button_verified(&self, slot: u8, raw: [u8; 3]) -> Result<Vec<G3mButtonSlot>, String> {
        let (slots, chunk_len, mut table) = self.with_session(|| self.read_keymap_raw())?;
        if slot as usize >= slots {
            return Err(format!("按键槽位 {slot} 超出范围 (0-{})", slots - 1));
        }
        let base = slot as usize * 3;
        table[base..base + 3].copy_from_slice(&raw);

        // Path 1: try volatile live-write (0x0B) without session.
        let live_ok = self
            .write_keymap_chunks(write_cmd::KEY_MAPPING_LIVE, &table, chunk_len)
            .is_ok();
        if live_ok {
            if let Ok((_s, _c, rb)) = self.with_session(|| self.read_keymap_raw()) {
                if rb == table {
                    return Ok(parse_button_slots(&rb));
                }
            }
        }

        // Path 2: persistent write (0x09) wrapped inside a configuration session.
        let _ = self.with_session(|| {
            self.write_keymap_chunks(write_cmd::KEY_MAPPING_PERSISTENT, &table, chunk_len)
        });

        let (_s, _c, verify) = self.with_session(|| self.read_keymap_raw())?;
        if verify[base..base + 3] != raw {
            return Err(
                "当前鼠标固件拒绝或忽略了按键映射写入（原始配置未受影响），改键仍需官方驱动或更高固件支持"
                    .to_string(),
            );
        }
        Ok(parse_button_slots(&verify))
    }

    pub fn restore_factory_profile(&self) -> Result<G3mProStatus, String> {
        let defaults: &[(u8, u16, &str)] = &[
            (0, 400, "#ff0000"),
            (1, 800, "#fe6523"),
            (2, 1000, "#fce514"),
            (3, 1200, "#00c400"),
            (4, 1400, "#00ce7f"),
            (5, 1600, "#090087"),
            (6, 2500, "#210143"),
        ];
        let mut edits = Vec::new();
        for &(slot, dpi, color) in defaults {
            edits.push(G3mProEdit::StageEnabled {
                slot,
                enabled: true,
            });
            edits.push(G3mProEdit::Dpi { slot, dpi });
            edits.push(G3mProEdit::Color {
                slot,
                color: color.to_string(),
            });
        }
        edits.push(G3mProEdit::ActiveStage { slot: 5 });
        edits.push(G3mProEdit::PollingRate { rate: 1000 });
        edits.push(G3mProEdit::Debounce { milliseconds: 8 });
        edits.push(G3mProEdit::LiftOff {
            level: "Low".to_string(),
        });
        edits.push(G3mProEdit::AngleSnapping { enabled: false });
        edits.push(G3mProEdit::RippleControl { enabled: false });
        self.apply_edits_and_verify(&edits)
    }
}

fn parse_button_slots(table: &[u8]) -> Vec<G3mButtonSlot> {
    let mut out = Vec::new();
    for (idx, chunk) in table.chunks_exact(3).enumerate() {
        let raw = [chunk[0], chunk[1], chunk[2]];
        if idx < G3M_SLOT_NAMES.len() || raw != [0, 0, 0] {
            let name = G3M_SLOT_NAMES
                .get(idx)
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("扩展槽位 {idx}"));
            let (kind, label) = describe_g3m_key_action(raw);
            out.push(G3mButtonSlot {
                slot: idx as u8,
                name,
                raw,
                kind,
                label,
            });
        }
    }
    out
}

pub type BatchProfileUpdate = ([u8; PROFILE_LEN], Vec<(u8, u8)>);

pub fn apply_edits_in_memory(
    profile: &[u8; PROFILE_LEN],
    header: &[u8; HEADER_LEN],
    edits: &[G3mProEdit],
) -> Result<BatchProfileUpdate, String> {
    let mut working = *profile;
    let mut runtimes = Vec::new();
    for edit in edits {
        let current = decode_header_and_profile(header, &working)?;
        let (next, runtime) = apply_edit(&working, &current, edit)?;
        working = next;
        if let Some(rt) = runtime {
            runtimes.push(rt);
        }
    }
    Ok((working, runtimes))
}

fn is_retryable_mouse_error(err: &str) -> bool {
    // Do not retry user validation errors or explicit sleep wakeup prompts.
    if err.contains("休眠")
        || err.contains("范围")
        || err.contains("步进")
        || err.contains("仅支持")
        || err.contains("至少需要保留")
        || err.contains("不能禁用")
        || err.contains("尚未启用")
    {
        return false;
    }
    err.contains("超时")
        || err.contains("未响应")
        || err.contains("回读校验不一致")
        || err.contains("未收到")
        || err.contains("错误码")
}

pub fn edit_resilient(edits: &[G3mProEdit]) -> Result<G3mProStatus, String> {
    let mut last_err = String::new();
    for attempt in 0..3 {
        let result = HecateDriver::open().and_then(|d| d.apply_edits_and_verify(edits));
        match result {
            Ok(status) => return Ok(status),
            Err(e) => {
                last_err = e.clone();
                if attempt < 2 && is_retryable_mouse_error(&e) {
                    thread::sleep(Duration::from_millis(180 * (attempt as u64 + 1)));
                    continue;
                }
                return Err(e);
            }
        }
    }
    Err(last_err)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn live_header() -> [u8; HEADER_LEN] {
        [
            0xaa, 0x55, 0x00, 0x00, 0x20, 0x2a, 0x18, 0x00, 0x01, 0x95, 0x33, 0x32, 0x07, 0x02,
            0x32, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        ]
    }

    fn live_profile() -> [u8; PROFILE_LEN] {
        let mut p = [0u8; PROFILE_LEN];
        p[RATE_OFFSET] = 3; // 1000Hz
        p[ACTIVE_STAGE_OFFSET] = 5; // 1600 DPI
        let values: [(u16, [u8; 3]); 7] = [
            (400, [0xff, 0x00, 0x00]),
            (800, [0xfe, 0x65, 0x23]),
            (1000, [0xfc, 0xe5, 0x14]),
            (1200, [0x00, 0xc4, 0x00]),
            (1400, [0x00, 0xce, 0x7f]),
            (1600, [0x09, 0x00, 0x87]),
            (2500, [0x21, 0x01, 0x43]),
        ];
        for (slot, (dpi, rgb)) in values.iter().enumerate() {
            let off = stage_offset(slot);
            p[off] = 1;
            let enc = (dpi - 50) / 50;
            p[off + 2..off + 4].copy_from_slice(&enc.to_le_bytes());
            p[off + 6..off + 9].copy_from_slice(rgb);
        }
        p[DEBOUNCE_OFFSET] = 2; // 8ms
        p[LIFT_OFFSET] = 0; // Low
        p
    }

    #[test]
    fn decode_live_g3m_pro_header_and_profile() {
        let hdr = live_header();
        let prof = live_profile();
        assert_eq!(parse_chunk_length(&hdr).unwrap(), 24);
        let s = decode_header_and_profile(&hdr, &prof).unwrap();
        assert_eq!(s.sensor_id, 13205);
        assert_eq!(s.dpi_base, 50);
        assert_eq!(s.dpi_step, 50);
        assert_eq!(s.stages.len(), 7);
        assert_eq!(s.active_slot, 5);
        assert_eq!(s.active_dpi, 1600);
        assert_eq!(s.polling_rate_hz, 1000);
        assert_eq!(s.debounce_ms, Some(8));
        assert_eq!(s.lift_off_distance.as_deref(), Some("Low"));
    }

    #[test]
    fn edit_only_mutates_intended_bytes() {
        let hdr = live_header();
        let prof = live_profile();
        let settings = decode_header_and_profile(&hdr, &prof).unwrap();
        let (updated, runtime) =
            apply_edit(&prof, &settings, &G3mProEdit::PollingRate { rate: 500 }).unwrap();
        assert_eq!(runtime, Some((write_cmd::POLLING_RATE, 2)));
        for i in 0..PROFILE_LEN {
            if i == RATE_OFFSET {
                assert_eq!(updated[i], 2);
            } else {
                assert_eq!(updated[i], prof[i]);
            }
        }
    }

    #[test]
    fn battery_decode_matches_live_capture() {
        let bat = decode_battery(&[0x64, 0x02, 0, 0, 0, 0], true).unwrap();
        assert_eq!(bat.percent, 100);
        assert_eq!(bat.state, "Full");
        let dis = decode_battery(&[72, 0], false).unwrap();
        assert_eq!(dis.percent, 72);
        assert_eq!(dis.state, "Discharging");
    }

    #[test]
    fn batch_edits_apply_in_single_profile_mutation() {
        let hdr = live_header();
        let prof = live_profile();
        let edits = [
            G3mProEdit::PollingRate { rate: 500 },
            G3mProEdit::Debounce { milliseconds: 4 },
            G3mProEdit::ActiveStage { slot: 3 },
        ];
        let (updated, runtimes) = apply_edits_in_memory(&prof, &hdr, &edits).unwrap();
        assert_eq!(updated[RATE_OFFSET], 2);
        assert_eq!(updated[DEBOUNCE_OFFSET], 0);
        assert_eq!(updated[ACTIVE_STAGE_OFFSET], 3);
        assert_eq!(runtimes.len(), 2);
    }

    #[test]
    fn decodes_g3m_button_actions() {
        assert_eq!(
            describe_g3m_key_action([0x10, 0x01, 0x00]),
            ("mouse".to_string(), "鼠标左键".to_string())
        );
        assert_eq!(
            describe_g3m_key_action([0x13, 0x03, 0x00]),
            ("dpi_cycle".to_string(), "DPI 循环".to_string())
        );
        assert_eq!(
            describe_g3m_key_action([0x20, 0x01, 0x06]),
            ("keyboard".to_string(), "Ctrl+C".to_string())
        );
    }
}
