use rusqlite::{Connection, Result};
use std::path::Path;

pub fn init_db(path: &Path) -> Result<()> {
    let conn = Connection::open(path)?;
    conn.execute_batch("
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS tracks (
            id           TEXT PRIMARY KEY,
            path         TEXT NOT NULL UNIQUE,
            title        TEXT NOT NULL,
            artist       TEXT,
            album        TEXT,
            album_artist TEXT,
            track_number INTEGER,
            year         INTEGER,
            duration_secs REAL NOT NULL DEFAULT 0,
            artwork_path TEXT,
            date_added   TEXT NOT NULL,
            play_count   INTEGER NOT NULL DEFAULT 0,
            rating       INTEGER NOT NULL DEFAULT 0,
            liked        INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS playlists (
            id          TEXT PRIMARY KEY,
            name        TEXT NOT NULL,
            description TEXT,
            image_data  TEXT,
            created_at  TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
            playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
            track_id    TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
            position    INTEGER NOT NULL,
            PRIMARY KEY (playlist_id, track_id)
        );

        CREATE TABLE IF NOT EXISTS watch_folders (
            path TEXT PRIMARY KEY
        );
    ")?;

    // Migrations — silently ignored if columns already exist
    let _ = conn.execute("ALTER TABLE tracks ADD COLUMN album_artist TEXT", []);
    let _ = conn.execute("ALTER TABLE tracks ADD COLUMN liked INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE playlists ADD COLUMN description TEXT", []);
    let _ = conn.execute("ALTER TABLE playlists ADD COLUMN image_data TEXT", []);

    Ok(())
}

pub fn open(path: &Path) -> Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
    Ok(conn)
}
