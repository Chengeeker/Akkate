mod audio_viz;
mod commands;
mod hid;
mod protocol;
mod state;
mod sys_mouse;
mod tray;
mod worker;

use state::AppState;
use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

fn dir_is_writable(dir: &Path) -> bool {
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

fn resolve_writable_webview_dir<R: tauri::Runtime>(app: &tauri::App<R>) -> PathBuf {
    let mut candidates = Vec::new();
    if let Ok(dir) = app.path().app_local_data_dir() {
        candidates.push(dir);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join("data").join("webview"));
        }
    }
    candidates.push(std::env::temp_dir().join("Akkate").join("webview"));

    for dir in &candidates {
        if dir_is_writable(dir) {
            return dir.clone();
        }
    }
    std::env::temp_dir().join("Akkate").join("webview")
}

#[cfg(windows)]
fn show_fatal_error(msg: &str) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null_mut;
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

    let title: Vec<u16> = OsStr::new("Akkate 启动失败")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let body: Vec<u16> = OsStr::new(msg)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    unsafe {
        MessageBoxW(null_mut(), body.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR);
    }
}

#[cfg(not(windows))]
fn show_fatal_error(msg: &str) {
    eprintln!("Akkate 启动失败: {msg}");
}

#[cfg(windows)]
fn apply_win11_rounded_corners(window: &tauri::WebviewWindow) {
    use std::ffi::c_void;
    use windows_sys::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };

    if let Ok(hwnd) = window.hwnd() {
        let pref: u32 = DWMWCP_ROUND as u32;
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd.0 as windows_sys::Win32::Foundation::HWND,
                DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                &pref as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(not(windows))]
fn apply_win11_rounded_corners(_window: &tauri::WebviewWindow) {}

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
            commands::akko_set_report_rate,
            commands::akko_set_kb_options,
            commands::akko_factory_reset,
            commands::akko_set_music_viz,
            commands::akko_get_music_viz,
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
            commands::hecate_read_buttons,
            commands::hecate_set_button,
            commands::hecate_reset_buttons,
            commands::hecate_import_official_buttons,
            commands::hecate_get_macros,
            commands::hecate_save_macros,
            commands::hecate_factory_reset,
            commands::get_system_mouse_settings,
            commands::set_system_mouse_settings,
            commands::get_settings,
            commands::update_settings,
            commands::apply_preset,
            commands::write_text_file,
            commands::read_text_file,
        ])
        .setup(|app| {
            let start_minimized = std::env::args().any(|a| a == "--minimized");
            let webview_dir = resolve_writable_webview_dir(app);

            let mut win_builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("Akkate")
                    .inner_size(1140.0, 760.0)
                    .min_inner_size(760.0, 560.0)
                    .center()
                    .decorations(false)
                    .data_directory(webview_dir)
                    .visible(!start_minimized);

            if let Some(icon) = app.default_window_icon() {
                win_builder = win_builder.icon(icon.clone())?;
            }

            let main_window = match win_builder.build() {
                Ok(w) => w,
                Err(err) => {
                    let msg = format!(
                        "创建主窗口失败：{err}\n\n请确认系统已安装 Microsoft Edge WebView2 Runtime，并避免在只读或受限低完整性目录中直接运行。"
                    );
                    show_fatal_error(&msg);
                    return Err(Box::new(err));
                }
            };
            apply_win11_rounded_corners(&main_window);

            let handle = app.handle().clone();
            if let Err(err) = tray::setup_tray(&handle) {
                eprintln!("系统托盘初始化失败（不影响主窗口使用）: {err}");
            }

            // Start the single-owner coalescing HID worker for Akko 5108B.
            handle.state::<AppState>().akko_worker.spawn(handle.clone());

            let poll_handle = handle.clone();
            thread::spawn(move || loop {
                let _ = commands::refresh_devices_internal(&poll_handle, true);
                let interval = {
                    let state = poll_handle.state::<AppState>();
                    let sec = state.settings.lock().unwrap().poll_interval_sec;
                    sec.clamp(5, 300)
                };
                thread::sleep(Duration::from_secs(interval as u64));
            });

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
