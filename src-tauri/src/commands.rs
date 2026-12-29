use crate::protocol::akko::{
    AkkoDriver, AkkoLedParams, AkkoSleepTimes, AkkoStatus, KeyBinding, MacroDefinition, RgbColor,
};
use crate::protocol::hecate::{G3mProEdit, G3mProStatus, HecateDriver};
use crate::state::{AppSettings, AppState, OverviewState, QuickPreset};
use crate::tray::update_tray;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn refresh_devices_internal<R: Runtime>(app: &AppHandle<R>) -> OverviewState {
    let state = app.state::<AppState>();

    let keyboard = {
        let _guard = state.akko_lock.lock().unwrap();
        match AkkoDriver::open().and_then(|d| d.read_status()) {
            Ok(status) => Some(status),
            Err(_) => None,
        }
    };

    let mouse = {
        let _guard = state.hecate_lock.lock().unwrap();
        match HecateDriver::open().and_then(|d| d.read_status()) {
            Ok(status) => Some(status),
            Err(_) => None,
        }
    };

    let overview = OverviewState {
        keyboard,
        mouse,
        updated_at_ms: now_ms(),
    };
    *state.overview.lock().unwrap() = overview.clone();
    update_tray(app, &overview);
    let _ = app.emit("devices-updated", &overview);
    overview
}

#[tauri::command]
pub fn get_overview(app: AppHandle) -> OverviewState {
    refresh_devices_internal(&app)
}

#[tauri::command]
pub fn akko_read_status(state: State<'_, AppState>) -> Result<AkkoStatus, String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_status()
}

#[tauri::command]
pub fn akko_set_led(
    app: AppHandle,
    state: State<'_, AppState>,
    params: AkkoLedParams,
) -> Result<AkkoStatus, String> {
    let status = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open()?.set_led(&params)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.keyboard = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    let _ = app.emit("devices-updated", &snap);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_side_led(
    app: AppHandle,
    state: State<'_, AppState>,
    params: AkkoLedParams,
) -> Result<AkkoStatus, String> {
    let status = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open()?.set_side_led(&params)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.keyboard = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile: u8,
) -> Result<AkkoStatus, String> {
    let status = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open()?.set_profile(profile)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.keyboard = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    let _ = app.emit("devices-updated", &snap);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_debounce(
    app: AppHandle,
    state: State<'_, AppState>,
    debounce_ms: u8,
) -> Result<AkkoStatus, String> {
    let status = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open()?.set_debounce(debounce_ms)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.keyboard = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_sleep(
    app: AppHandle,
    state: State<'_, AppState>,
    sleep: AkkoSleepTimes,
) -> Result<AkkoStatus, String> {
    let status = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open()?.set_sleep(&sleep)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.keyboard = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    Ok(status)
}

#[tauri::command]
pub fn akko_read_keymap(
    state: State<'_, AppState>,
    profile: u8,
) -> Result<Vec<KeyBinding>, String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_keymap(profile)
}

#[tauri::command]
pub fn akko_set_key(
    state: State<'_, AppState>,
    profile: u8,
    key_index: u8,
    layer: u8,
    raw: [u8; 4],
) -> Result<(), String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_key(profile, key_index, layer, raw)
}

#[tauri::command]
pub fn akko_read_fn_layer(
    state: State<'_, AppState>,
    fn_sys: u8,
    profile: u8,
) -> Result<Vec<KeyBinding>, String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_fn_layer(fn_sys, profile)
}

#[tauri::command]
pub fn akko_set_fn_key(
    state: State<'_, AppState>,
    fn_sys: u8,
    profile: u8,
    key_index: u8,
    raw: [u8; 4],
) -> Result<(), String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_fn_key(fn_sys, profile, key_index, raw)
}

#[tauri::command]
pub fn akko_read_userpic(
    state: State<'_, AppState>,
    slot: u8,
) -> Result<Vec<RgbColor>, String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_userpic(slot)
}

#[tauri::command]
pub fn akko_set_userpic(
    state: State<'_, AppState>,
    slot: u8,
    colors: Vec<RgbColor>,
) -> Result<(), String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_userpic(slot, &colors)
}

#[tauri::command]
pub fn akko_read_macro(
    state: State<'_, AppState>,
    index: u8,
) -> Result<MacroDefinition, String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_macro(index)
}

#[tauri::command]
pub fn akko_set_macro(
    state: State<'_, AppState>,
    def: MacroDefinition,
) -> Result<(), String> {
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_macro(&def)
}

#[tauri::command]
pub fn hecate_read_status(state: State<'_, AppState>) -> Result<G3mProStatus, String> {
    let _guard = state.hecate_lock.lock().unwrap();
    HecateDriver::open()?.read_status()
}

#[tauri::command]
pub fn hecate_edit(
    app: AppHandle,
    state: State<'_, AppState>,
    edit: G3mProEdit,
) -> Result<G3mProStatus, String> {
    let status = {
        let _guard = state.hecate_lock.lock().unwrap();
        HecateDriver::open()?.apply_edit_and_verify(&edit)?
    };
    let mut ov = state.overview.lock().unwrap();
    ov.mouse = Some(status.clone());
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(&app, &snap);
    let _ = app.emit("devices-updated", &snap);
    Ok(status)
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    state.save_settings(&settings)?;
    *state.settings.lock().unwrap() = settings.clone();
    Ok(settings)
}

#[tauri::command]
pub fn apply_preset(
    app: AppHandle,
    state: State<'_, AppState>,
    preset: QuickPreset,
) -> Result<OverviewState, String> {
    let mut errors = Vec::new();

    if preset.keyboard_profile.is_some() || preset.keyboard_led.is_some() {
        let _guard = state.akko_lock.lock().unwrap();
        match AkkoDriver::open() {
            Ok(driver) => {
                if let Some(p) = preset.keyboard_profile {
                    if let Err(e) = driver.set_profile(p) {
                        errors.push(format!("键盘配置切换失败: {e}"));
                    }
                }
                if let Some(ref led) = preset.keyboard_led {
                    if let Err(e) = driver.set_led(led) {
                        errors.push(format!("键盘灯效应用失败: {e}"));
                    }
                }
            }
            Err(e) => errors.push(e),
        }
    }

    if preset.mouse_dpi_slot.is_some()
        || preset.mouse_polling_rate.is_some()
        || preset.mouse_debounce_ms.is_some()
    {
        let _guard = state.hecate_lock.lock().unwrap();
        match HecateDriver::open() {
            Ok(driver) => {
                if let Some(slot) = preset.mouse_dpi_slot {
                    if let Err(e) = driver.apply_edit_and_verify(&G3mProEdit::ActiveStage { slot })
                    {
                        errors.push(format!("鼠标 DPI 切换失败: {e}"));
                    }
                }
                if let Some(rate) = preset.mouse_polling_rate {
                    if let Err(e) = driver.apply_edit_and_verify(&G3mProEdit::PollingRate { rate })
                    {
                        errors.push(format!("鼠标回报率设置失败: {e}"));
                    }
                }
                if let Some(milliseconds) = preset.mouse_debounce_ms {
                    if let Err(e) =
                        driver.apply_edit_and_verify(&G3mProEdit::Debounce { milliseconds })
                    {
                        errors.push(format!("鼠标去抖动设置失败: {e}"));
                    }
                }
            }
            Err(e) => errors.push(e),
        }
    }

    let overview = refresh_devices_internal(&app);
    if errors.is_empty() {
        Ok(overview)
    } else {
        Err(errors.join("；"))
    }
}

#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("保存文件失败: {e}"))
}

#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("读取文件失败: {e}"))
}
