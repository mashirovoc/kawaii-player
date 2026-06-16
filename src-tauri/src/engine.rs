use std::fs::File;
use std::sync::mpsc::{self, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use rodio::{Decoder, DeviceSinkBuilder, Player, Source};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::compressor::{CompressorSource, CompressorState, SharedCompressor};
use crate::eq::{EqSource, EqState, SharedEq};

#[derive(Debug, Serialize, Clone)]
pub struct PositionEvent {
    pub position_secs: f64,
}

#[derive(Debug, Serialize, Clone)]
pub struct PlayerStateEvent {
    pub is_playing: bool,
    pub track_id: Option<String>,
    pub duration_secs: f64,
}

pub enum AudioCmd {
    Load { path: String, track_id: String, duration_secs: f64 },
    CrossfadeLoad { path: String, track_id: String, duration_secs: f64 },
    Pause,
    Resume,
    Stop,
    Seek(f64),
    SetVolume(f32),
    SetEqBands { gains_db: [f32; 10], enabled: bool },
    SetCrossfadeSecs(f64),
}

pub struct AudioHandle {
    pub tx: SyncSender<AudioCmd>,
    pub eq: SharedEq,
    pub compressor: SharedCompressor,
}

unsafe impl Send for AudioHandle {}
unsafe impl Sync for AudioHandle {}

impl AudioHandle {
    pub fn spawn(app: AppHandle) -> Self {
        let (tx, rx) = mpsc::sync_channel::<AudioCmd>(64);
        let eq: SharedEq = Arc::new(Mutex::new(EqState::default()));
        let eq_thread = Arc::clone(&eq);
        let compressor: SharedCompressor = Arc::new(Mutex::new(CompressorState::default()));
        let comp_thread = Arc::clone(&compressor);

        let (fft_tx, fft_rx) = mpsc::sync_channel::<Vec<f32>>(4);

        std::thread::Builder::new()
            .name("audio-engine".into())
            .spawn(move || {
                let device_sink = DeviceSinkBuilder::open_default_sink()
                    .expect("audio output unavailable");
                let player_a = Player::connect_new(&device_sink.mixer());
                let player_b = Player::connect_new(&device_sink.mixer());
                player_a.pause();
                player_b.pause();

                // Indexed as [0, 1]; `active` is the currently playing slot
                let mut players = (player_a, player_b);
                let mut active: usize = 0; // 0 = player_a, 1 = player_b
                let mut track_ids  = [None::<String>, None::<String>];
                let mut track_durs = [0.0f64; 2];
                let mut was_empty  = [true; 2];
                let mut last_pos   = 0.0f64;

                // Crossfade state
                let mut crossfade_secs: f64 = 0.0;
                let mut crossfade_active = false;
                let mut crossfade_triggered = false;
                let mut crossfade_start = Instant::now();

                let mut user_volume = 1.0f32;
                let mut is_playing = false;

                macro_rules! player {
                    ($idx:expr) => { if $idx == 0 { &players.0 } else { &players.1 } }
                }
                macro_rules! player_mut {
                    ($idx:expr) => { if $idx == 0 { &mut players.0 } else { &mut players.1 } }
                }

                fn inactive(active: usize) -> usize { 1 - active }

                fn load_source(
                    path: &str,
                    eq: &SharedEq,
                    comp: &SharedCompressor,
                    fft_tx: &SyncSender<Vec<f32>>,
                ) -> Option<impl rodio::Source<Item = f32>> {
                    let file = File::open(path).ok()?;
                    let src  = Decoder::try_from(file).ok()?;
                    let eq_src   = EqSource::new(src, Arc::clone(eq), fft_tx.clone());
                    let comp_src = CompressorSource::new(eq_src, Arc::clone(comp));
                    Some(comp_src)
                }

                loop {
                    // ── Process commands ──────────────────────────────────────
                    while let Ok(cmd) = rx.try_recv() {
                        match cmd {
                            AudioCmd::Load { path, track_id, duration_secs } => {
                                // Cancel any crossfade; hard-stop everything
                                players.0.stop();
                                players.1.stop();
                                track_ids  = [None, None];
                                crossfade_active    = false;
                                crossfade_triggered = false;
                                active = 0;

                                if let Some(src) = load_source(&path, &eq_thread, &comp_thread, &fft_tx) {
                                    player_mut!(active).append(src);
                                    player_mut!(active).set_volume(user_volume);
                                    player_mut!(active).play();
                                    track_ids[active]  = Some(track_id.clone());
                                    track_durs[active] = duration_secs;
                                    was_empty[active]  = false;
                                    last_pos   = 0.0;
                                    is_playing = true;
                                    let _ = app.emit("player:state", PlayerStateEvent {
                                        is_playing: true,
                                        track_id: Some(track_id),
                                        duration_secs,
                                    });
                                }
                            }

                            AudioCmd::CrossfadeLoad { path, track_id, duration_secs } => {
                                let ina = inactive(active);
                                player_mut!(ina).stop();
                                if let Some(src) = load_source(&path, &eq_thread, &comp_thread, &fft_tx) {
                                    player_mut!(ina).append(src);
                                    player_mut!(ina).set_volume(0.0);
                                    player_mut!(ina).play();
                                    track_ids[ina]  = Some(track_id.clone());
                                    track_durs[ina] = duration_secs;
                                    was_empty[ina]  = false;
                                    crossfade_active = true;
                                    crossfade_start  = Instant::now();
                                    let _ = app.emit("player:state", PlayerStateEvent {
                                        is_playing: true,
                                        track_id: Some(track_id),
                                        duration_secs,
                                    });
                                }
                            }

                            AudioCmd::Pause => {
                                player_mut!(active).pause();
                                if crossfade_active {
                                    player_mut!(inactive(active)).pause();
                                }
                                is_playing = false;
                                let _ = app.emit("player:state", PlayerStateEvent {
                                    is_playing: false,
                                    track_id: track_ids[active].clone(),
                                    duration_secs: track_durs[active],
                                });
                            }

                            AudioCmd::Resume => {
                                if track_ids[active].is_some() {
                                    player_mut!(active).play();
                                    if crossfade_active {
                                        player_mut!(inactive(active)).play();
                                    }
                                    is_playing = true;
                                    let _ = app.emit("player:state", PlayerStateEvent {
                                        is_playing: true,
                                        track_id: track_ids[active].clone(),
                                        duration_secs: track_durs[active],
                                    });
                                }
                            }

                            AudioCmd::Stop => {
                                players.0.stop();
                                players.1.stop();
                                track_ids  = [None, None];
                                crossfade_active    = false;
                                crossfade_triggered = false;
                                is_playing = false;
                                let _ = app.emit("player:state", PlayerStateEvent {
                                    is_playing: false,
                                    track_id: None,
                                    duration_secs: 0.0,
                                });
                            }

                            AudioCmd::Seek(secs) => {
                                // Cancel crossfade on seek
                                if crossfade_active {
                                    let ina = inactive(active);
                                    player_mut!(ina).stop();
                                    track_ids[ina] = None;
                                    crossfade_active = false;
                                    player_mut!(active).set_volume(user_volume);
                                }
                                let _ = player_mut!(active).try_seek(Duration::from_secs_f64(secs));
                                last_pos = secs;
                                crossfade_triggered = false;
                            }

                            AudioCmd::SetVolume(v) => {
                                user_volume = v;
                                if !crossfade_active {
                                    player_mut!(active).set_volume(user_volume);
                                }
                                // During crossfade the loop updates volumes each tick
                            }

                            AudioCmd::SetEqBands { gains_db, enabled } => {
                                let mut st = eq_thread.lock().unwrap();
                                st.gains_db = gains_db;
                                st.enabled  = enabled;
                            }

                            AudioCmd::SetCrossfadeSecs(secs) => {
                                crossfade_secs = secs;
                            }
                        }
                    }

                    // ── Emit FFT to frontend ──────────────────────────────────
                    while let Ok(bands) = fft_rx.try_recv() {
                        let _ = app.emit("player:fft", &bands);
                    }

                    // ── Crossfade progress ────────────────────────────────────
                    if crossfade_active && crossfade_secs > 0.0 {
                        let elapsed = crossfade_start.elapsed().as_secs_f64();
                        let t = (elapsed / crossfade_secs).min(1.0) as f32;
                        let ina = inactive(active);
                        player_mut!(active).set_volume((1.0 - t) * user_volume);
                        player_mut!(ina).set_volume(t * user_volume);

                        if t >= 1.0 {
                            player_mut!(active).stop();
                            track_ids[active] = None;
                            active = ina; // swap: inactive becomes the new active
                            crossfade_active    = false;
                            crossfade_triggered = false;
                            last_pos = player!(active).get_pos().as_secs_f64();
                            player_mut!(active).set_volume(user_volume);
                        }
                    }

                    // ── Position tracking & crossfade trigger ─────────────────
                    if track_ids[active].is_some() && is_playing {
                        let pos = player!(active).get_pos().as_secs_f64();
                        let dur = track_durs[active];

                        if (pos - last_pos).abs() > 0.05 || pos < last_pos {
                            last_pos = pos;
                            let _ = app.emit("player:position", PositionEvent { position_secs: pos });
                        }

                        // Trigger crossfade when near end
                        let remaining = dur - pos;
                        if crossfade_secs > 0.0
                            && !crossfade_triggered
                            && !crossfade_active
                            && remaining > 0.0
                            && remaining <= crossfade_secs
                        {
                            crossfade_triggered = true;
                            let _ = app.emit("player:crossfade_start", ());
                        }

                        // Natural track end (no crossfade in progress)
                        let empty_now = player!(active).empty();
                        if empty_now && !was_empty[active] && !crossfade_active {
                            let _ = app.emit("player:ended", ());
                            track_ids[active]   = None;
                            crossfade_triggered = false;
                            is_playing = false;
                        }
                        was_empty[active] = empty_now;
                    }

                    std::thread::sleep(Duration::from_millis(16));
                }
            })
            .expect("audio thread spawn failed");

        AudioHandle { tx, eq, compressor }
    }
}
