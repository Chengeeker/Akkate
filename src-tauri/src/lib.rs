mod commands;
mod hid;
mod protocol;
mod state;
mod tray;

use state::AppState;
use std::thread;
use std::time::Duration;
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::get_overview,
            commands::akko_read_status,
            commands::akko_set_led,
            commands::akko_set_side_led,
            commands::akko_set_profile,
            commands::akko_set_debounce,
            commands::akko_set_sleep,
            commands::akko_read_keymap,
            commands::akko_set_key,
            commands::akko_read_fn_layer,
            commands::akko_set_fn_key,
            commands::akko_read_userpic,
            commands::akko_set_userpic,
            commands::akko_read_macro,
            commands::akko_set_macro,
            commands::hecate_read_status,
            commands::hecate_edit,
            commands::get_settings,
            commands::update_settings,
            commands::apply_preset,
            commands::write_text_file,
            commands::read_text_file,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            tray::setup_tray(&handle)?;

            let poll_handle = handle.clone();
            thread::spawn(move || loop {
                let _ = commands::refresh_devices_internal(&poll_handle);
                let interval = {
                    let state = poll_handle.state::<AppState>();
                    let sec = state.settings.lock().unwrap().poll_interval_sec;
                    sec.clamp(5, 300)
                };
                thread::sleep(Duration::from_secs(interval as u64));
            });

            if std::env::args().any(|a| a == "--minimized") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let minimize = window
                    .app_handle()
                    .state::<AppState>()
                    .settings
                    .lock()
                    .unwrap()
                    .minimize_to_tray;
                if minimize {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Akkate");
}
