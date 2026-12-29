use crate::protocol::akko::{AkkoLedParams, AkkoStatus};
use crate::protocol::hecate::G3mProStatus;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickPreset {
    pub id: String,
    pub name: String,
    pub description: String,
    pub builtin: bool,
    pub keyboard_profile: Option<u8>,
    pub keyboard_led: Option<AkkoLedParams>,
    pub mouse_dpi_slot: Option<u8>,
    pub mouse_polling_rate: Option<u16>,
    pub mouse_debounce_ms: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String, // "system" | "light" | "dark"
    pub minimize_to_tray: bool,
    pub poll_interval_sec: u32,
    pub autostart: bool,
    pub presets: Vec<QuickPreset>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "system".to_string(),
            minimize_to_tray: true,
            poll_interval_sec: 15,
            autostart: false,
            presets: default_presets(),
        }
    }
}

pub fn default_presets() -> Vec<QuickPreset> {
    vec![
        QuickPreset {
            id: "office".to_string(),
            name: "办公均衡".to_string(),
            description: "柔和静白背光 + 1600 DPI / 500 Hz".to_string(),
            builtin: true,
            keyboard_profile: Some(0),
            keyboard_led: Some(AkkoLedParams {
                mode: 1,
                speed: 1,
                brightness: 2,
                direction: 0,
                dazzle: false,
                r: 235,
                g: 232,
                b: 255,
                userpic_slot: 0,
            }),
            mouse_dpi_slot: Some(5),
            mouse_polling_rate: Some(500),
            mouse_debounce_ms: Some(8),
        },
        QuickPreset {
            id: "gaming".to_string(),
            name: "电竞高刷".to_string(),
            description: "彩虹波浪灯效 + 1000 Hz / 4 ms 去抖动".to_string(),
            builtin: true,
            keyboard_profile: Some(1),
            keyboard_led: Some(AkkoLedParams {
                mode: 4,
                speed: 3,
                brightness: 4,
                direction: 0,
                dazzle: true,
                r: 103,
                g: 80,
                b: 164,
                userpic_slot: 0,
            }),
            mouse_dpi_slot: Some(5),
            mouse_polling_rate: Some(1000),
            mouse_debounce_ms: Some(4),
        },
        QuickPreset {
            id: "night".to_string(),
            name: "夜间低光".to_string(),
            description: "低亮暗紫常亮 + 1200 DPI / 500 Hz".to_string(),
            builtin: true,
            keyboard_profile: Some(0),
            keyboard_led: Some(AkkoLedParams {
                mode: 1,
                speed: 0,
                brightness: 1,
                direction: 0,
                dazzle: false,
                r: 160,
                g: 130,
                b: 230,
                userpic_slot: 0,
            }),
            mouse_dpi_slot: Some(3),
            mouse_polling_rate: Some(500),
            mouse_debounce_ms: Some(8),
        },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct OverviewState {
    pub keyboard: Option<AkkoStatus>,
    pub mouse: Option<G3mProStatus>,
    pub updated_at_ms: u64,
}

pub struct AppState {
    pub akko_lock: Mutex<()>,
    pub hecate_lock: Mutex<()>,
    pub settings: Mutex<AppSettings>,
    pub overview: Mutex<OverviewState>,
    settings_path: PathBuf,
}

impl AppState {
    pub fn new() -> Self {
        let settings_path = resolve_settings_path();
        let settings = load_settings(&settings_path);
        Self {
            akko_lock: Mutex::new(()),
            hecate_lock: Mutex::new(()),
            settings: Mutex::new(settings),
            overview: Mutex::new(OverviewState::default()),
            settings_path,
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        if let Some(parent) = self.settings_path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("无法创建配置目录: {e}"))?;
        }
        let json =
            serde_json::to_string_pretty(settings).map_err(|e| format!("序列化配置失败: {e}"))?;
        fs::write(&self.settings_path, json).map_err(|e| format!("写入配置文件失败: {e}"))?;
        Ok(())
    }
}

fn dir_is_writable(dir: &std::path::Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(".akkate_write_probe");
    match fs::write(&probe, b"ok") {
        Ok(()) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn resolve_settings_path() -> PathBuf {
    let mut candidates = Vec::new();
    if let Ok(appdata) = std::env::var("APPDATA") {
        candidates.push(PathBuf::from(appdata).join("Akkate"));
    }
    if let Ok(home) = std::env::var("HOME") {
        candidates.push(PathBuf::from(home).join(".config").join("akkate"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join("data"));
        }
    }
    candidates.push(std::env::temp_dir().join("Akkate"));

    for dir in candidates {
        if dir_is_writable(&dir) {
            return dir.join("settings.json");
        }
    }
    std::env::temp_dir().join("Akkate").join("settings.json")
}

fn load_settings(path: &PathBuf) -> AppSettings {
    let Ok(raw) = fs::read_to_string(path) else {
        return AppSettings::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}
