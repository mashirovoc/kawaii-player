use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "ウィンドウを表示", true, None::<&str>)?;
    let play_pause = MenuItem::with_id(app, "play_pause", "⏯  再生 / 停止", true, None::<&str>)?;
    let prev = MenuItem::with_id(app, "prev", "⏮  前の曲", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "⏭  次の曲", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[
        &show, &sep1,
        &play_pause, &prev, &next,
        &sep2, &quit,
    ])?;

    let _tray = TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .tooltip("kawaii player ♥")
        .show_menu_on_left_click(false)
        .on_menu_event({
            let app = app.clone();
            move |_tray, event| match event.id.as_ref() {
                "show" => {
                    if let Some(w) = app.get_webview_window("main") {
                        w.show().ok();
                        w.set_focus().ok();
                    }
                }
                "quit" => app.exit(0),
                "play_pause" => { app.emit("tray:play_pause", ()).ok(); }
                "prev"       => { app.emit("tray:prev", ()).ok(); }
                "next"       => { app.emit("tray:next", ()).ok(); }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(w) = app.get_webview_window("main") {
                    if w.is_visible().unwrap_or(false) {
                        w.hide().ok();
                    } else {
                        w.show().ok();
                        w.set_focus().ok();
                    }
                }
            }
        })
        .build(app)?;

    Ok(())
}
