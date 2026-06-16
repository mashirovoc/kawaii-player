mod db;
mod audio;
mod engine;
mod eq;
mod compressor;
mod artwork_server;
mod library;
mod commands;
mod smtc;
mod tray;
mod watcher;
mod discord;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            use tauri::{Emitter, Manager};
            // 2nd instance args → forward to running app as file:opened event
            if let Some(path) = argv.into_iter().skip(1).find(|a| !a.starts_with('-')) {
                app.emit("file:opened", path).ok();
            }
            if let Some(win) = app.get_webview_window("main") {
                win.show().ok();
                win.set_focus().ok();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .setup(|app| {
            use tauri::Manager;

            let app_dir = app.path().app_data_dir().expect("failed to get app data dir");
            std::fs::create_dir_all(&app_dir).ok();
            std::fs::create_dir_all(app_dir.join("artwork")).ok();

            let db_path = app_dir.join("kawaii.db");
            db::init_db(&db_path).expect("failed to init database");

            // Audio engine
            let handle = app.handle().clone();
            let audio = engine::AudioHandle::spawn(handle);
            app.manage(audio);

            // Folder watcher
            let watcher_handle = watcher::WatcherHandle::spawn(app.handle().clone());
            // 既存の監視フォルダをDBから読み込んで監視開始
            // + 起動時に1度フルスキャン＆削除済みファイルのクリーンアップ
            // （アプリが閉じている間の変更はファイル監視では検知できないため）
            {
                let conn = db::open(&db_path).expect("db open for watcher");
                let artwork_dir = app_dir.join("artwork");
                let mut stmt = conn.prepare("SELECT path FROM watch_folders").unwrap();
                let folders: Vec<String> = stmt
                    .query_map([], |r| r.get::<_, String>(0))
                    .unwrap()
                    .filter_map(|r| r.ok())
                    .collect();
                for f in &folders {
                    let dir = std::path::Path::new(f);
                    if dir.exists() {
                        library::scan_directory(&conn, dir, &artwork_dir);
                    }
                    library::cleanup_missing_tracks(&conn, dir);
                    watcher_handle.add(f);
                }
            }
            app.manage(watcher_handle);

            // Discord Rich Presence
            let discord_handle = discord::DiscordHandle::spawn();
            app.manage(discord_handle);

            // Artwork HTTP server (serves cover art to SMTC via localhost)
            // Embed chibi.png at compile time as the no-artwork fallback
            let chibi_bytes = include_bytes!("../../src/assets/chara/chibi.png").to_vec();
            let artwork_srv = artwork_server::ArtworkServer::spawn(chibi_bytes);
            app.manage(artwork_srv);

            // SMTC (System Media Transport Controls)
            let hwnd: Option<isize> = {
                #[cfg(target_os = "windows")]
                {
                    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
                    if let Some(w) = app.get_webview_window("main") {
                        w.window_handle().ok().and_then(|h| {
                            if let RawWindowHandle::Win32(wh) = h.as_raw() {
                                Some(wh.hwnd.get())
                            } else {
                                None
                            }
                        })
                    } else {
                        None
                    }
                }
                #[cfg(not(target_os = "windows"))]
                { None }
            };
            let smtc_handle = smtc::SmtcHandle::spawn(app.handle().clone(), hwnd);
            app.manage(smtc_handle);

            // System tray
            tray::setup_tray(app.handle())?;

            // 起動時にファイルパスが渡された場合は遅延 emit（UI 初期化後）
            let startup_args: Vec<String> = std::env::args()
                .skip(1)
                .filter(|a| !a.starts_with('-'))
                .collect();
            if let Some(path) = startup_args.into_iter().next() {
                let h = app.handle().clone();
                std::thread::spawn(move || {
                    use tauri::Emitter;
                    std::thread::sleep(std::time::Duration::from_millis(1800));
                    h.emit("file:opened", path).ok();
                });
            }

            // Close button → minimize to tray instead of quit
            if let Some(main_win) = app.get_webview_window("main") {
                let win = main_win.clone();
                main_win.on_window_event(move |ev| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = ev {
                        api.prevent_close();
                        win.hide().ok();
                    }
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_tracks,
            commands::scan_folder,
            commands::scan_all_folders,
            commands::play_track,
            commands::pause_playback,
            commands::resume_playback,
            commands::stop_playback,
            commands::seek_to,
            commands::set_volume,
            commands::get_artwork_base64,
            commands::toggle_like,
            commands::get_watch_folders,
            commands::add_watch_folder,
            commands::remove_watch_folder,
            commands::get_playlists,
            commands::create_playlist,
            commands::delete_playlist,
            commands::rename_playlist,
            commands::update_playlist_meta,
            commands::add_track_to_playlist,
            commands::remove_track_from_playlist,
            commands::get_playlist_tracks,
            commands::smtc_set_metadata,
            commands::smtc_set_playback,
            commands::tray_update_tooltip,
            commands::set_eq_bands,
            commands::crossfade_load,
            commands::set_crossfade_secs,
            commands::set_compressor,
            commands::get_file_metadata,
            commands::update_discord_presence,
            commands::clear_discord_presence,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
