use crate::commands::refresh_devices_internal;
use crate::protocol::hecate::{edit_resilient, G3mProEdit};
use crate::state::{AppState, OverviewState};
use std::thread;
use tauri::menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime};

pub const TRAY_ID: &str = "akkate-tray";

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let overview = app.state::<AppState>().overview.lock().unwrap().clone();
    let menu = build_tray_menu(app, &overview)?;
    let tooltip = build_tooltip(&overview);

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip(tooltip)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref().to_string();
            handle_menu_event(app, &id);
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

pub fn update_tray<R: Runtime>(app: &AppHandle<R>, overview: &OverviewState) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(build_tooltip(overview)));
        if let Ok(menu) = build_tray_menu(app, overview) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

fn build_tooltip(overview: &OverviewState) -> String {
    let kb_line = match &overview.keyboard {
        Some(kb) if kb.connected => {
            format!("键盘: 5108B (配置 {})", kb.active_profile + 1)
        }
        _ => "键盘: 未连接".to_string(),
    };
    let mouse_line = match &overview.mouse {
        Some(m) if m.connected => {
            let bat = m
                .battery
                .as_ref()
                .map(|b| format!("{}%", b.percent))
                .unwrap_or_else(|| "—".to_string());
            let dpi = m
                .settings
                .as_ref()
                .map(|s| format!("{} DPI", s.active_dpi))
                .unwrap_or_else(|| "—".to_string());
            format!("鼠标: G3M PRO ({bat} · {dpi})")
        }
        _ => "鼠标: 未连接".to_string(),
    };
    format!("Akkate\n{kb_line}\n{mouse_line}")
}

fn build_tray_menu<R: Runtime>(
    app: &AppHandle<R>,
    overview: &OverviewState,
) -> tauri::Result<tauri::menu::Menu<R>> {
    let show_item = MenuItemBuilder::with_id("show", "显示主窗口").build(app)?;

    let mut dpi_sub = SubmenuBuilder::new(app, "鼠标 DPI 档位");
    if let Some(settings) = overview.mouse.as_ref().and_then(|m| m.settings.as_ref()) {
        for stage in &settings.stages {
            if !stage.enabled {
                continue;
            }
            let checked = stage.slot == settings.active_slot;
            let item = CheckMenuItemBuilder::with_id(
                format!("mouse_stage:{}", stage.slot),
                format!("档位 {} · {} DPI", stage.slot + 1, stage.dpi),
            )
            .checked(checked)
            .build(app)?;
            dpi_sub = dpi_sub.item(&item);
        }
    } else {
        let item = MenuItemBuilder::with_id("mouse_offline", "鼠标未连接")
            .enabled(false)
            .build(app)?;
        dpi_sub = dpi_sub.item(&item);
    }

    let mut kb_sub = SubmenuBuilder::new(app, "键盘配置");
    let active_profile = overview.keyboard.as_ref().map(|k| k.active_profile);
    for idx in 0..4u8 {
        let item = CheckMenuItemBuilder::with_id(
            format!("kb_profile:{idx}"),
            format!("配置 {}", idx + 1),
        )
        .checked(active_profile == Some(idx))
        .enabled(overview.keyboard.as_ref().is_some_and(|k| k.connected))
        .build(app)?;
        kb_sub = kb_sub.item(&item);
    }

    let refresh_item = MenuItemBuilder::with_id("refresh", "立即刷新设备").build(app)?;
    let quit_item = MenuItemBuilder::with_id("quit", "退出 Akkate").build(app)?;

    MenuBuilder::new(app)
        .item(&show_item)
        .separator()
        .item(&dpi_sub.build()?)
        .item(&kb_sub.build()?)
        .separator()
        .item(&refresh_item)
        .item(&quit_item)
        .build()
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if id == "show" {
        show_main_window(app);
    } else if id == "quit" {
        app.state::<AppState>().audio_viz.stop();
        app.exit(0);
    } else if id == "refresh" {
        let handle = app.clone();
        thread::spawn(move || {
            let _ = refresh_devices_internal(&handle, false);
        });
    } else if let Some(slot_str) = id.strip_prefix("mouse_stage:") {
        if let Ok(slot) = slot_str.parse::<u8>() {
            let handle = app.clone();
            thread::spawn(move || {
                let state = handle.state::<AppState>();
                state.mark_user_activity();
                let _guard = state.hecate_lock.lock().unwrap();
                let _ = edit_resilient(&[G3mProEdit::ActiveStage { slot }]);
                drop(_guard);
                let _ = refresh_devices_internal(&handle, false);
            });
        }
    } else if let Some(prof_str) = id.strip_prefix("kb_profile:") {
        if let Ok(profile) = prof_str.parse::<u8>() {
            let clamped = profile.min(3);
            let state = app.state::<AppState>();
            state.mark_user_activity();
            let snap = {
                let mut ov = state.overview.lock().unwrap();
                if let Some(kb) = ov.keyboard.as_mut() {
                    kb.active_profile = clamped;
                }
                ov.clone()
            };
            update_tray(app, &snap);
            let _ = app.emit("devices-updated", &snap);
            state.akko_worker.enqueue_profile(clamped);
        }
    }
}
