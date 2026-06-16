use std::sync::mpsc::{self, Receiver, SyncSender};
use std::time::Duration;
use souvlaki::{
    MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig,
};
use tauri::{AppHandle, Emitter};

pub enum SmtcCmd {
    Metadata {
        title: String,
        artist: String,
        album: String,
        duration_secs: f64,
        artwork_url: Option<String>,
    },
    Playback {
        is_playing: bool,
        position_secs: f64,
    },
    Stopped,
}

pub struct SmtcHandle {
    pub tx: SyncSender<SmtcCmd>,
}

unsafe impl Send for SmtcHandle {}
unsafe impl Sync for SmtcHandle {}

impl SmtcHandle {
    pub fn spawn(app: AppHandle, hwnd: Option<isize>) -> Self {
        let (tx, rx) = mpsc::sync_channel::<SmtcCmd>(32);
        std::thread::Builder::new()
            .name("smtc".into())
            .spawn(move || smtc_thread(app, rx, hwnd))
            .expect("smtc thread spawn");
        SmtcHandle { tx }
    }

    pub fn set_metadata(&self, title: &str, artist: &str, album: &str, duration_secs: f64, artwork_url: Option<String>) {
        self.tx.try_send(SmtcCmd::Metadata {
            title: title.into(),
            artist: artist.into(),
            album: album.into(),
            duration_secs,
            artwork_url,
        }).ok();
    }

    pub fn set_playback(&self, is_playing: bool, position_secs: f64) {
        self.tx.try_send(SmtcCmd::Playback { is_playing, position_secs }).ok();
    }

    pub fn set_stopped(&self) {
        self.tx.try_send(SmtcCmd::Stopped).ok();
    }
}

fn smtc_thread(app: AppHandle, rx: Receiver<SmtcCmd>, hwnd: Option<isize>) {
    #[cfg(target_os = "windows")]
    let config = PlatformConfig {
        dbus_name: "com.kawaii.player",
        display_name: "Kawaii Player",
        hwnd: hwnd.map(|h| h as *mut std::ffi::c_void),
    };

    #[cfg(target_os = "macos")]
    let config = PlatformConfig {
        app_name: "Kawaii Player",
    };

    #[cfg(target_os = "linux")]
    let config = PlatformConfig {
        dbus_name: "com.kawaii.player",
        display_name: "Kawaii Player",
    };

    // Suppress unused warning on non-Windows
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    let _ = hwnd;

    let mut controls = match MediaControls::new(config) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[smtc] init failed: {e:?}");
            return;
        }
    };

    {
        let app = app.clone();
        let _ = controls.attach(move |ev: MediaControlEvent| match ev {
            MediaControlEvent::Play | MediaControlEvent::Toggle => {
                app.emit("smtc:play", ()).ok();
            }
            MediaControlEvent::Pause => {
                app.emit("smtc:pause", ()).ok();
            }
            MediaControlEvent::Next => {
                app.emit("smtc:next", ()).ok();
            }
            MediaControlEvent::Previous => {
                app.emit("smtc:prev", ()).ok();
            }
            MediaControlEvent::Stop => {
                app.emit("smtc:stop", ()).ok();
            }
            _ => {}
        });
    }

    loop {
        match rx.recv_timeout(Duration::from_millis(200)) {
            Ok(SmtcCmd::Metadata { title, artist, album, duration_secs, artwork_url }) => {
                let meta_result = controls.set_metadata(MediaMetadata {
                    title: Some(&title),
                    artist: Some(&artist),
                    album: Some(&album),
                    cover_url: artwork_url.as_deref(),
                    duration: Some(Duration::from_secs_f64(duration_secs)),
                });
                if meta_result.is_err() {
                    controls.set_metadata(MediaMetadata {
                        title: Some(&title),
                        artist: Some(&artist),
                        album: Some(&album),
                        cover_url: None,
                        duration: Some(Duration::from_secs_f64(duration_secs)),
                    }).ok();
                }
                controls.set_playback(MediaPlayback::Playing { progress: None }).ok();
            }
            Ok(SmtcCmd::Playback { is_playing, position_secs }) => {
                let pb = if is_playing {
                    MediaPlayback::Playing {
                        progress: Some(MediaPosition(Duration::from_secs_f64(position_secs))),
                    }
                } else {
                    MediaPlayback::Paused {
                        progress: Some(MediaPosition(Duration::from_secs_f64(position_secs))),
                    }
                };
                controls.set_playback(pb).ok();
            }
            Ok(SmtcCmd::Stopped) => {
                controls.set_playback(MediaPlayback::Stopped).ok();
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
}
