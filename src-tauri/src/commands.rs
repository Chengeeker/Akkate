use crate::protocol::akko::{
    AkkoDriver, AkkoLedParams, AkkoSleepTimes, AkkoStatus, KeyBinding, MacroDefinition, RgbColor,
};
use crate::protocol::hecate::{edit_resilient, G3mProEdit, G3mProStatus, HecateDriver};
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

pub fn refresh_devices_internal<R: Runtime>(
    app: &AppHandle<R>,
    is_background_poll: bool,
) -> OverviewState {
    let state = app.state::<AppState>();

    // Avoid contending with USB EP0 while user is actively dragging sliders or clicking effects.
    if is_background_poll && state.is_user_recently_active(3000) {
        return state.overview.lock().unwrap().clone();
    }

    let keyboard = {
        let _guard = state.akko_lock.lock().unwrap();
        AkkoDriver::open().and_then(|mut d| d.read_status()).ok()
    };

    let mouse = {
        let _guard = state.hecate_lock.lock().unwrap();
        HecateDriver::open().and_then(|d| d.read_status()).ok()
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

fn update_optimistic_keyboard<R: Runtime, F>(
    app: &AppHandle<R>,
    state: &AppState,
    mutate: F,
) -> Result<AkkoStatus, String>
where
    F: FnOnce(&mut AkkoStatus),
{
    let mut ov = state.overview.lock().unwrap();
    let status = ov
        .keyboard
        .as_mut()
        .ok_or_else(|| "未检测到 Akko 5108B 键盘".to_string())?;
    mutate(status);
    let updated = status.clone();
    ov.updated_at_ms = now_ms();
    let snap = ov.clone();
    drop(ov);
    update_tray(app, &snap);
    let _ = app.emit("devices-updated", &snap);
    Ok(updated)
}

#[tauri::command]
pub fn get_overview(app: AppHandle) -> OverviewState {
    refresh_devices_internal(&app, false)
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
    state.mark_user_activity();
    let status = update_optimistic_keyboard(&app, &state, |kb| kb.led = params.clone())?;
    state.akko_worker.enqueue_led(params);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_side_led(
    app: AppHandle,
    state: State<'_, AppState>,
    params: AkkoLedParams,
) -> Result<AkkoStatus, String> {
    state.mark_user_activity();
    let status = update_optimistic_keyboard(&app, &state, |kb| kb.side_led = params.clone())?;
    state.akko_worker.enqueue_side_led(params);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile: u8,
) -> Result<AkkoStatus, String> {
    if profile > 3 {
        return Err("配置编号超出范围 (0-3)".to_string());
    }
    state.mark_user_activity();
    let status = update_optimistic_keyboard(&app, &state, |kb| kb.active_profile = profile)?;
    state.akko_worker.enqueue_profile(profile);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_debounce(
    app: AppHandle,
    state: State<'_, AppState>,
    debounce_ms: u8,
) -> Result<AkkoStatus, String> {
    state.mark_user_activity();
    let clamped = debounce_ms.min(50);
    let status = update_optimistic_keyboard(&app, &state, |kb| kb.debounce_ms = clamped)?;
    state.akko_worker.enqueue_debounce(clamped);
    Ok(status)
}

#[tauri::command]
pub fn akko_set_sleep(
    app: AppHandle,
    state: State<'_, AppState>,
    sleep: AkkoSleepTimes,
) -> Result<AkkoStatus, String> {
    state.mark_user_activity();
    let status = update_optimistic_keyboard(&app, &state, |kb| kb.sleep = sleep.clone())?;
    state.akko_worker.enqueue_sleep(sleep);
    Ok(status)
}

#[tauri::command]
pub fn akko_read_keymap(
    state: State<'_, AppState>,
    profile: u8,
) -> Result<Vec<KeyBinding>, String> {
    state.mark_user_activity();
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
    state.mark_user_activity();
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_key(profile, key_index, layer, raw)
}

#[tauri::command]
pub fn akko_read_fn_layer(
    state: State<'_, AppState>,
    fn_sys: u8,
    profile: u8,
) -> Result<Vec<KeyBinding>, String> {
    state.mark_user_activity();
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
    state.mark_user_activity();
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_fn_key(fn_sys, profile, key_index, raw)
}

#[tauri::command]
pub fn akko_read_userpic(
    state: State<'_, AppState>,
    slot: u8,
) -> Result<Vec<RgbColor>, String> {
    state.mark_user_activity();
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_userpic(slot)
}

#[tauri::command]
pub fn akko_set_userpic(
    state: State<'_, AppState>,
    slot: u8,
    colors: Vec<RgbColor>,
) -> Result<(), String> {
    state.mark_user_activity();
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.set_userpic(slot, &colors)
}

#[tauri::command]
pub fn akko_read_macro(
    state: State<'_, AppState>,
    index: u8,
) -> Result<MacroDefinition, String> {
    state.mark_user_activity();
    let _guard = state.akko_lock.lock().unwrap();
    AkkoDriver::open()?.read_macro(index)
}

#[tauri::command]
pub fn akko_set_macro(
    state: State<'_, AppState>,
    def: MacroDefinition,
) -> Result<(), String> {
    state.mark_user_activity();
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
    state.mark_user_activity();
    let status = {
        let _guard = state.hecate_lock.lock().unwrap();
        edit_resilient(&[edit])?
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
    state.mark_user_activity();
    let mut errors = Vec::new();

    if preset.keyboard_profile.is_some() || preset.keyboard_led.is_some() {
        let mut ov = state.overview.lock().unwrap();
        if let Some(kb) = ov.keyboard.as_mut() {
            if let Some(p) = preset.keyboard_profile {
                kb.active_profile = p.min(3);
                state.akko_worker.enqueue_profile(p.min(3));
            }
            if let Some(ref led) = preset.keyboard_led {
                kb.led = led.clone();
                state.akko_worker.enqueue_led(led.clone());
            }
            ov.updated_at_ms = now_ms();
        }
    }

    let mut mouse_edits = Vec::new();
    if let Some(slot) = preset.mouse_dpi_slot {
        mouse_edits.push(G3mProEdit::ActiveStage { slot });
    }
    if let Some(rate) = preset.mouse_polling_rate {
        mouse_edits.push(G3mProEdit::PollingRate { rate });
    }
    if let Some(milliseconds) = preset.mouse_debounce_ms {
        mouse_edits.push(G3mProEdit::Debounce { milliseconds });
    }

    if !mouse_edits.is_empty() {
        let _guard = state.hecate_lock.lock().unwrap();
        match edit_resilient(&mouse_edits) {
            Ok(ms) => {
                let mut ov = state.overview.lock().unwrap();
                ov.mouse = Some(ms);
                ov.updated_at_ms = now_ms();
            }
            Err(e) => errors.push(e),
        }
    }

    let snap = state.overview.lock().unwrap().clone();
    update_tray(&app, &snap);
    let _ = app.emit("devices-updated", &snap);

    if errors.is_empty() {
        Ok(snap)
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
