use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use crate::engine::{AudioCmd, AudioHandle};
use crate::compressor::CompressorState;
use crate::smtc::SmtcHandle;
use crate::artwork_server::ArtworkServer;
use crate::watcher::WatcherHandle;

// ── External file metadata ──────────────────────────────────────────────────

static VIDEO_EXTS: &[&str] = &["mp4", "mkv", "avi", "mov", "webm", "m4v", "wmv"];
static AUDIO_EXTS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "wma", "aiff"];

#[derive(Serialize)]
pub struct FileMetadataDto {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_secs: f64,
    pub artwork_data: Option<String>, // "data:image/jpeg;base64,..."
    pub is_video: bool,
    pub is_supported: bool,
}

#[tauri::command]
pub fn get_file_metadata(path: String) -> Result<FileMetadataDto, String> {
    use lofty::file::{AudioFile, TaggedFileExt};
    use lofty::probe::Probe;
    use lofty::tag::Accessor;
    use lofty::picture::PictureType;
    use base64::Engine;

    let p = std::path::Path::new(&path);
    let ext = p.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let fallback_title = p.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown")
        .to_string();

    let is_video = VIDEO_EXTS.contains(&ext.as_str());
    let is_audio = AUDIO_EXTS.contains(&ext.as_str());

    if is_video {
        return Ok(FileMetadataDto {
            title: fallback_title,
            artist: None, album: None,
            duration_secs: 0.0, // determined by <video> element
            artwork_data: None,
            is_video: true, is_supported: true,
        });
    }

    if !is_audio {
        return Ok(FileMetadataDto {
            title: fallback_title,
            artist: None, album: None, duration_secs: 0.0,
            artwork_data: None, is_video: false, is_supported: false,
        });
    }

    let tagged = match (|| -> lofty::error::Result<_> {
        Probe::open(&path)?.guess_file_type()?.read()
    })() {
        Ok(t) => t,
        Err(_) => return Ok(FileMetadataDto {
            title: fallback_title,
            artist: None, album: None, duration_secs: 0.0,
            artwork_data: None, is_video: false, is_supported: true,
        }),
    };

    let duration_secs = tagged.properties().duration().as_secs_f64();
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag());

    let title = tag.and_then(|t| t.title().map(|s| s.to_string()))
        .unwrap_or(fallback_title);
    let artist = tag.and_then(|t| t.artist().map(|s| s.to_string()));
    let album  = tag.and_then(|t| t.album().map(|s| s.to_string()));

    let artwork_data = tag.and_then(|t| {
        let pics = t.pictures();
        let pic = pics.iter()
            .find(|p| p.pic_type() == PictureType::CoverFront)
            .or_else(|| pics.first())?;
        use lofty::picture::MimeType;
        let mime = match pic.mime_type() {
            Some(MimeType::Png) => "image/png",
            _ => "image/jpeg",
        };
        let enc = base64::engine::general_purpose::STANDARD.encode(pic.data());
        Some(format!("data:{};base64,{}", mime, enc))
    });

    Ok(FileMetadataDto {
        title, artist, album, duration_secs, artwork_data,
        is_video: false, is_supported: true,
    })
}

#[derive(Serialize, Deserialize, Clone)]
pub struct TrackDto {
    pub id: String,
    pub path: String,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub track_number: Option<u32>,
    pub year: Option<i32>,
    pub duration_secs: f64,
    pub artwork_path: Option<String>,
    pub date_added: String,
    pub play_count: u32,
    pub liked: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct PlaylistDto {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub image_data: Option<String>,
    pub created_at: String,
    pub track_count: u32,
}

fn db_path(app: &AppHandle) -> std::path::PathBuf {
    app.path().app_data_dir().unwrap().join("kawaii.db")
}

fn artwork_dir(app: &AppHandle) -> std::path::PathBuf {
    let dir = app.path().app_data_dir().unwrap().join("artwork");
    std::fs::create_dir_all(&dir).ok();
    dir
}

// ── Library ────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_tracks(app: AppHandle) -> Result<Vec<TrackDto>, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id,path,title,artist,album,album_artist,track_number,year,
                    duration_secs,artwork_path,date_added,play_count,liked
             FROM tracks ORDER BY artist, album, track_number, title",
        )
        .map_err(|e| e.to_string())?;

    let tracks = stmt
        .query_map([], |row| {
            Ok(TrackDto {
                id: row.get(0)?,
                path: row.get(1)?,
                title: row.get(2)?,
                artist: row.get(3)?,
                album: row.get(4)?,
                album_artist: row.get(5)?,
                track_number: row.get(6)?,
                year: row.get(7)?,
                duration_secs: row.get(8)?,
                artwork_path: row.get(9)?,
                date_added: row.get(10)?,
                play_count: row.get(11)?,
                liked: row.get::<_, i64>(12).map(|v| v != 0)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(tracks)
}

#[tauri::command]
pub fn scan_folder(app: AppHandle, path: String) -> Result<usize, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let dir = std::path::Path::new(&path);
    if !dir.exists() {
        return Err("フォルダが存在しません".into());
    }
    let artwork = artwork_dir(&app);
    let count = crate::library::scan_directory(&conn, dir, &artwork);
    Ok(count)
}

// ── Likes ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn toggle_like(app: AppHandle, track_id: String) -> Result<bool, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let current: i64 = conn
        .query_row("SELECT liked FROM tracks WHERE id = ?1", [&track_id], |r| r.get(0))
        .unwrap_or(0);
    let new_val = if current == 0 { 1i64 } else { 0i64 };
    conn.execute("UPDATE tracks SET liked = ?1 WHERE id = ?2", rusqlite::params![new_val, track_id])
        .map_err(|e| e.to_string())?;
    Ok(new_val != 0)
}

// ── Watch Folders ──────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_watch_folders(app: AppHandle) -> Result<Vec<String>, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT path FROM watch_folders ORDER BY path")
        .map_err(|e| e.to_string())?;
    let paths = stmt.query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(paths)
}

#[tauri::command]
pub fn add_watch_folder(app: AppHandle, path: String) -> Result<(), String> {
    if !std::path::Path::new(&path).exists() {
        return Err("フォルダが存在しません".into());
    }
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute("INSERT OR IGNORE INTO watch_folders (path) VALUES (?1)", [&path])
        .map_err(|e| e.to_string())?;
    if let Some(w) = app.try_state::<WatcherHandle>() {
        w.add(&path);
    }
    Ok(())
}

#[tauri::command]
pub fn remove_watch_folder(app: AppHandle, path: String) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM watch_folders WHERE path = ?1", [&path])
        .map_err(|e| e.to_string())?;
    if let Some(w) = app.try_state::<WatcherHandle>() {
        w.remove(&path);
    }
    Ok(())
}

#[tauri::command]
pub fn scan_all_folders(app: AppHandle) -> Result<usize, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT path FROM watch_folders")
        .map_err(|e| e.to_string())?;
    let folders: Vec<String> = stmt.query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let artwork = artwork_dir(&app);
    let total = folders.iter().map(|f| {
        let dir = std::path::Path::new(f);
        let added = if dir.exists() {
            crate::library::scan_directory(&conn, dir, &artwork)
        } else {
            0
        };
        crate::library::cleanup_missing_tracks(&conn, dir);
        added
    }).sum();
    Ok(total)
}

// ── Playback ───────────────────────────────────────────────────────────────

fn send(app: &AppHandle, cmd: AudioCmd) -> Result<(), String> {
    app.state::<AudioHandle>()
        .tx
        .send(cmd)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn play_track(app: AppHandle, path: String, track_id: String, duration_secs: f64) -> Result<(), String> {
    send(&app, AudioCmd::Load { path, track_id, duration_secs })
}

#[tauri::command]
pub fn pause_playback(app: AppHandle) -> Result<(), String> { send(&app, AudioCmd::Pause) }

#[tauri::command]
pub fn resume_playback(app: AppHandle) -> Result<(), String> { send(&app, AudioCmd::Resume) }

#[tauri::command]
pub fn stop_playback(app: AppHandle) -> Result<(), String> { send(&app, AudioCmd::Stop) }

#[tauri::command]
pub fn seek_to(app: AppHandle, secs: f64) -> Result<(), String> { send(&app, AudioCmd::Seek(secs)) }

#[tauri::command]
pub fn set_volume(app: AppHandle, volume: f32) -> Result<(), String> { send(&app, AudioCmd::SetVolume(volume)) }

// ── SMTC ───────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn smtc_set_metadata(
    app: AppHandle,
    title: String, artist: String, album: String, duration_secs: f64,
    artwork_path: Option<String>,
) -> Result<(), String> {
    let artwork_url = app.try_state::<ArtworkServer>().map(|srv| {
        srv.set_path(artwork_path);
        srv.url()
    });
    if let Some(smtc) = app.try_state::<SmtcHandle>() {
        smtc.set_metadata(&title, &artist, &album, duration_secs, artwork_url);
    }
    Ok(())
}

#[tauri::command]
pub fn smtc_set_playback(
    app: AppHandle,
    is_playing: bool, position_secs: f64,
) -> Result<(), String> {
    if let Some(smtc) = app.try_state::<SmtcHandle>() {
        smtc.set_playback(is_playing, position_secs);
    }
    Ok(())
}

#[tauri::command]
pub fn set_eq_bands(app: AppHandle, gains_db: Vec<f32>, enabled: bool) -> Result<(), String> {
    let mut arr = [0.0f32; 10];
    for (i, &g) in gains_db.iter().enumerate().take(10) {
        arr[i] = g.clamp(-12.0, 12.0);
    }
    send(&app, AudioCmd::SetEqBands { gains_db: arr, enabled })
}

#[tauri::command]
pub fn tray_update_tooltip(app: AppHandle, text: String) -> Result<(), String> {
    let _ = text;
    let _ = app;
    Ok(())
}

// ── Crossfade ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn crossfade_load(app: AppHandle, path: String, track_id: String, duration_secs: f64) -> Result<(), String> {
    send(&app, AudioCmd::CrossfadeLoad { path, track_id, duration_secs })
}

#[tauri::command]
pub fn set_crossfade_secs(app: AppHandle, secs: f64) -> Result<(), String> {
    send(&app, AudioCmd::SetCrossfadeSecs(secs))
}

// ── Compressor ─────────────────────────────────────────────────────────────

#[tauri::command]
pub fn set_compressor(
    app: AppHandle,
    enabled: bool,
    threshold_db: f32,
    ratio: f32,
    attack_ms: f32,
    release_ms: f32,
    makeup_db: f32,
) -> Result<(), String> {
    let handle = app.state::<AudioHandle>();
    let mut st = handle.compressor.lock().map_err(|e| e.to_string())?;
    *st = CompressorState { enabled, threshold_db, ratio, attack_ms, release_ms, makeup_db };
    Ok(())
}

// ── Artwork ────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_artwork_base64(path: String) -> Result<String, String> {
    use base64::Engine;
    let data = std::fs::read(&path).map_err(|e| e.to_string())?;
    let ext = std::path::Path::new(&path).extension().and_then(|e| e.to_str()).unwrap_or("jpg");
    let mime = match ext { "png" => "image/png", "gif" => "image/gif", "webp" => "image/webp", _ => "image/jpeg" };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(&data)))
}

// ── Playlists ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_playlists(app: AppHandle) -> Result<Vec<PlaylistDto>, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT p.id, p.name, p.description, p.image_data, p.created_at,
                CAST(COUNT(pt.track_id) AS INTEGER) as track_count
         FROM playlists p
         LEFT JOIN playlist_tracks pt ON p.id = pt.playlist_id
         GROUP BY p.id ORDER BY p.created_at ASC",
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| {
        Ok(PlaylistDto {
            id: row.get(0)?,
            name: row.get(1)?,
            description: row.get(2)?,
            image_data: row.get(3)?,
            created_at: row.get(4)?,
            track_count: row.get(5)?,
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok()).collect();
    Ok(rows)
}

#[tauri::command]
pub fn create_playlist(
    app: AppHandle, name: String,
    description: Option<String>, image_data: Option<String>,
) -> Result<PlaylistDto, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO playlists (id, name, description, image_data, created_at) VALUES (?1,?2,?3,?4,?5)",
        rusqlite::params![id, name, description, image_data, now],
    ).map_err(|e| e.to_string())?;
    Ok(PlaylistDto { id, name, description: None, image_data: None, created_at: now, track_count: 0 })
}

#[tauri::command]
pub fn delete_playlist(app: AppHandle, id: String) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM playlists WHERE id = ?1", [&id]).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn rename_playlist(app: AppHandle, id: String, name: String) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute("UPDATE playlists SET name = ?1 WHERE id = ?2", rusqlite::params![name, id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn update_playlist_meta(
    app: AppHandle, id: String,
    description: Option<String>, image_data: Option<String>,
) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE playlists SET description = ?1, image_data = ?2 WHERE id = ?3",
        rusqlite::params![description, image_data, id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn add_track_to_playlist(app: AppHandle, playlist_id: String, track_id: String) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let pos: i64 = conn.query_row(
        "SELECT COALESCE(MAX(position), -1) + 1 FROM playlist_tracks WHERE playlist_id = ?1",
        [&playlist_id], |r| r.get(0),
    ).unwrap_or(0);
    conn.execute(
        "INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position) VALUES (?1,?2,?3)",
        rusqlite::params![playlist_id, track_id, pos],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn remove_track_from_playlist(app: AppHandle, playlist_id: String, track_id: String) -> Result<(), String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2",
        rusqlite::params![playlist_id, track_id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_playlist_tracks(app: AppHandle, playlist_id: String) -> Result<Vec<TrackDto>, String> {
    let conn = crate::db::open(&db_path(&app)).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT t.id,t.path,t.title,t.artist,t.album,t.album_artist,t.track_number,t.year,
                t.duration_secs,t.artwork_path,t.date_added,t.play_count,t.liked
         FROM tracks t
         JOIN playlist_tracks pt ON t.id = pt.track_id
         WHERE pt.playlist_id = ?1 ORDER BY pt.position",
    ).map_err(|e| e.to_string())?;
    let tracks = stmt.query_map([&playlist_id], |row| {
        Ok(TrackDto {
            id: row.get(0)?, path: row.get(1)?, title: row.get(2)?,
            artist: row.get(3)?, album: row.get(4)?, album_artist: row.get(5)?,
            track_number: row.get(6)?, year: row.get(7)?,
            duration_secs: row.get(8)?, artwork_path: row.get(9)?,
            date_added: row.get(10)?, play_count: row.get(11)?,
            liked: row.get::<_, i64>(12).map(|v| v != 0)?,
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok()).collect();
    Ok(tracks)
}

#[tauri::command]
pub fn update_discord_presence(
    app: AppHandle,
    title: String, artist: Option<String>, is_playing: bool,
) -> Result<(), String> {
    if let Some(h) = app.try_state::<crate::discord::DiscordHandle>() {
        h.update(&title, artist.as_deref(), is_playing);
    }
    Ok(())
}

#[tauri::command]
pub fn clear_discord_presence(app: AppHandle) -> Result<(), String> {
    if let Some(h) = app.try_state::<crate::discord::DiscordHandle>() {
        h.clear();
    }
    Ok(())
}
