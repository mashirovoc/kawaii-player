use discord_rich_presence::activity::{Activity, Assets, Timestamps};
use discord_rich_presence::{DiscordIpc, DiscordIpcClient};
use std::sync::mpsc::{self, SyncSender};
use std::time::{SystemTime, UNIX_EPOCH};

const CLIENT_ID: &str = "1516411015976452157";

pub enum PresenceCmd {
    Update { title: String, artist: Option<String>, is_playing: bool },
    Clear,
}

pub struct DiscordHandle {
    pub tx: SyncSender<PresenceCmd>,
}

unsafe impl Send for DiscordHandle {}
unsafe impl Sync for DiscordHandle {}

impl DiscordHandle {
    pub fn spawn() -> Self {
        let (tx, rx) = mpsc::sync_channel::<PresenceCmd>(8);

        std::thread::Builder::new()
            .name("discord-rpc".into())
            .spawn(move || {
                let mut client: Option<DiscordIpcClient> = None;
                let mut start_ts: i64 = now_secs();

                while let Ok(cmd) = rx.recv() {
                    // Discord アプリが起動していない場合は接続を諦めて次のコマンドへ
                    if client.is_none() {
                        if let Ok(mut c) = DiscordIpcClient::new(CLIENT_ID) {
                            if c.connect().is_ok() {
                                client = Some(c);
                            }
                        }
                    }
                    let Some(c) = client.as_mut() else { continue };

                    match cmd {
                        PresenceCmd::Update { title, artist, is_playing } => {
                            if is_playing {
                                start_ts = now_secs();
                            }
                            let state_text = artist.unwrap_or_else(|| "kawaii player".to_string());
                            let assets = Assets::new()
                                .large_image("logo")
                                .large_text("kawaii player");
                            let mut act = Activity::new()
                                .details(&title)
                                .state(&state_text)
                                .assets(assets);
                            if is_playing {
                                act = act.timestamps(Timestamps::new().start(start_ts));
                            }
                            if c.set_activity(act).is_err() {
                                // 切断されたとみなし、次回コマンドで再接続を試みる
                                client = None;
                            }
                        }
                        PresenceCmd::Clear => {
                            let _ = c.clear_activity();
                        }
                    }
                }
            })
            .expect("discord thread spawn failed");

        DiscordHandle { tx }
    }

    pub fn update(&self, title: &str, artist: Option<&str>, is_playing: bool) {
        let _ = self.tx.send(PresenceCmd::Update {
            title: title.to_string(),
            artist: artist.map(|s| s.to_string()),
            is_playing,
        });
    }

    pub fn clear(&self) {
        let _ = self.tx.send(PresenceCmd::Clear);
    }
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}
