use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::mpsc::{self, SyncSender};
use std::time::{Duration, Instant};

use notify::{Event, EventKind, RecursiveMode, Watcher, recommended_watcher};
use tauri::{AppHandle, Emitter, Manager};

pub enum WatchCmd {
    Add(String),
    Remove(String),
}

pub struct WatcherHandle {
    pub tx: SyncSender<WatchCmd>,
}

unsafe impl Send for WatcherHandle {}
unsafe impl Sync for WatcherHandle {}

impl WatcherHandle {
    pub fn spawn(app: AppHandle) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::sync_channel::<WatchCmd>(32);

        std::thread::Builder::new()
            .name("folder-watcher".into())
            .spawn(move || {
                // notify イベントを受け取るチャンネル
                let (ev_tx, ev_rx) = mpsc::channel::<notify::Result<Event>>();

                let mut watcher = recommended_watcher(move |res| {
                    let _ = ev_tx.send(res);
                })
                .expect("watcher init failed");

                let mut watched: HashSet<PathBuf> = HashSet::new();
                let mut last_scan: Option<(PathBuf, Instant)> = None;

                loop {
                    // コマンド処理（フォルダ追加/削除）
                    while let Ok(cmd) = cmd_rx.try_recv() {
                        match cmd {
                            WatchCmd::Add(path) => {
                                let p = PathBuf::from(&path);
                                if p.exists() && !watched.contains(&p) {
                                    if watcher.watch(&p, RecursiveMode::Recursive).is_ok() {
                                        watched.insert(p);
                                    }
                                }
                            }
                            WatchCmd::Remove(path) => {
                                let p = PathBuf::from(&path);
                                let _ = watcher.unwatch(&p);
                                watched.remove(&p);
                            }
                        }
                    }

                    // ファイルイベント処理（500ms デバウンス）
                    while let Ok(Ok(event)) = ev_rx.try_recv() {
                        if matches!(
                            event.kind,
                            EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(_)
                        ) {
                            // 変更されたファイルの親フォルダを特定
                            if let Some(path) = event.paths.first() {
                                let folder = if path.is_dir() {
                                    path.to_owned()
                                } else {
                                    path.parent().unwrap_or(path).to_owned()
                                };
                                // watched フォルダと一致するか確認
                                let root = watched.iter().find(|w| folder.starts_with(w)).cloned();
                                if let Some(root) = root {
                                    last_scan = Some((root, Instant::now()));
                                }
                            }
                        }
                    }

                    // デバウンス: 最後のイベントから 800ms 後にスキャン実行
                    if let Some((folder, ts)) = last_scan.take() {
                        if ts.elapsed() >= Duration::from_millis(800) {
                            rescan_and_notify(&app, &folder);
                        } else {
                            // まだデバウンス中 — 戻す
                            last_scan = Some((folder, ts));
                        }
                    }

                    std::thread::sleep(Duration::from_millis(100));
                }
            })
            .expect("watcher thread spawn failed");

        WatcherHandle { tx: cmd_tx }
    }

    pub fn add(&self, path: &str) {
        let _ = self.tx.send(WatchCmd::Add(path.to_string()));
    }

    pub fn remove(&self, path: &str) {
        let _ = self.tx.send(WatchCmd::Remove(path.to_string()));
    }
}

fn rescan_and_notify(app: &AppHandle, folder: &PathBuf) {
    use crate::commands::TrackDto;
    use tauri::Manager;

    let app_dir = app.path().app_data_dir().expect("app data dir");
    let db_path = app_dir.join("kawaii.db");
    let artwork_dir = app_dir.join("artwork");
    std::fs::create_dir_all(&artwork_dir).ok();

    if let Ok(conn) = crate::db::open(&db_path) {
        let added   = crate::library::scan_directory(&conn, folder, &artwork_dir);
        let removed = crate::library::cleanup_missing_tracks(&conn, folder);
        if added > 0 || removed > 0 {
            let _ = app.emit("library:changed", added as i64 - removed as i64);
        }
    }
}
