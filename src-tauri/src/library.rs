use std::path::Path;
use rusqlite::Connection;
use uuid::Uuid;
use chrono::Utc;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey};
use lofty::picture::PictureType;

static SUPPORTED_EXTS: &[&str] = &[
    "mp3", "flac", "wav", "aiff", "aac", "m4a", "ogg", "opus", "wma",
];

/// Removes DB entries whose files no longer exist under `dir`. Returns count removed.
pub fn cleanup_missing_tracks(conn: &Connection, dir: &Path) -> usize {
    let dir_str = format!("{}%", dir.to_string_lossy());
    let rows: Vec<(String, String)> = conn
        .prepare("SELECT id, path FROM tracks WHERE path LIKE ?1")
        .and_then(|mut s| {
            s.query_map([&dir_str], |r| Ok((r.get(0)?, r.get(1)?)))
                .map(|it| it.flatten().collect())
        })
        .unwrap_or_default();

    let mut removed = 0;
    for (id, path) in rows {
        if !Path::new(&path).exists() {
            if conn.execute("DELETE FROM tracks WHERE id = ?1", [&id]).is_ok() {
                removed += 1;
            }
        }
    }
    removed
}

pub fn scan_directory(conn: &Connection, dir: &Path, artwork_dir: &Path) -> usize {
    let Ok(entries) = std::fs::read_dir(dir) else { return 0 };
    let mut count = 0;

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            count += scan_directory(conn, &path, artwork_dir);
        } else if is_supported(&path) {
            if insert_track(conn, &path, artwork_dir) {
                count += 1;
            }
        }
    }
    count
}

fn is_supported(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| SUPPORTED_EXTS.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn insert_track(conn: &Connection, path: &Path, artwork_dir: &Path) -> bool {
    let path_str = path.to_string_lossy().to_string();

    let exists: bool = conn
        .query_row("SELECT 1 FROM tracks WHERE path = ?1", [&path_str], |_| Ok(true))
        .unwrap_or(false);

    if exists { return false; }

    let tagged = match (|| -> lofty::error::Result<_> {
        let probe = Probe::open(path)?;
        let guessed = probe.guess_file_type()?;
        guessed.read()
    })() {
        Ok(t) => t,
        Err(_) => return false,
    };

    let duration_secs = tagged.properties().duration().as_secs_f64();
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag());

    let title = tag
        .and_then(|t| t.title().map(|s| s.to_string()))
        .unwrap_or_else(|| {
            path.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string()
        });
    let artist: Option<String> = tag.and_then(|t| t.artist().map(|s| s.to_string()));
    let album: Option<String> = tag.and_then(|t| t.album().map(|s| s.to_string()));
    // album_artist for compilation album grouping
    let album_artist: Option<String> = tag.and_then(|t| {
        t.get_string(&ItemKey::AlbumArtist).map(|s| s.to_string())
    });
    let track_number: Option<u32> = tag.and_then(|t| t.track());
    let year: Option<i32> = tag.and_then(|t| t.year()).map(|y| y as i32);

    let track_id = Uuid::new_v4().to_string();

    let artwork_path: Option<String> = tag.and_then(|t| {
        let pics = t.pictures();
        let pic = pics.iter()
            .find(|p| p.pic_type() == PictureType::CoverFront)
            .or_else(|| pics.first())?;

        let ext = match pic.mime_type() {
            Some(lofty::picture::MimeType::Png) => "png",
            _ => "jpg",
        };
        let out = artwork_dir.join(format!("{}.{}", track_id, ext));
        std::fs::write(&out, pic.data()).ok()?;
        Some(out.to_string_lossy().to_string())
    });

    conn.execute(
        "INSERT OR IGNORE INTO tracks
            (id, path, title, artist, album, album_artist, track_number, year,
             duration_secs, artwork_path, date_added)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
        rusqlite::params![
            track_id, path_str, title, artist, album, album_artist,
            track_number, year, duration_secs, artwork_path,
            Utc::now().to_rfc3339(),
        ],
    ).is_ok()
}
