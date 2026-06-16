use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

pub struct ArtworkServer {
    pub port: u16,
    path: Arc<Mutex<Option<String>>>,
    fallback: Arc<Vec<u8>>,
}

unsafe impl Send for ArtworkServer {}
unsafe impl Sync for ArtworkServer {}

impl ArtworkServer {
    pub fn spawn(fallback: Vec<u8>) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("artwork server bind");
        let port = listener.local_addr().expect("artwork server addr").port();
        let path: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
        let path_srv = Arc::clone(&path);
        let fallback = Arc::new(fallback);
        let fallback_srv = Arc::clone(&fallback);

        std::thread::Builder::new()
            .name("artwork-http".into())
            .spawn(move || {
                for stream in listener.incoming().flatten() {
                    let p = path_srv.lock().unwrap().clone();
                    let fb = Arc::clone(&fallback_srv);
                    std::thread::spawn(move || serve(stream, p, fb));
                }
            })
            .expect("artwork server thread");

        ArtworkServer { port, path, fallback }
    }

    pub fn set_path(&self, p: Option<String>) {
        *self.path.lock().unwrap() = p;
    }

    // Always returns a URL — artwork if available, fallback chibi otherwise
    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}/artwork", self.port)
    }
}

fn serve(mut stream: std::net::TcpStream, path: Option<String>, fallback: Arc<Vec<u8>>) {
    let mut buf = [0u8; 2048];
    stream.read(&mut buf).ok();

    let data: Vec<u8> = path
        .as_deref()
        .and_then(|p| std::fs::read(p).ok())
        .unwrap_or_else(|| fallback.as_ref().clone());

    let mime = if data.starts_with(b"\xff\xd8\xff") {
        "image/jpeg"
    } else {
        "image/png"
    };
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\n\r\n",
        data.len()
    );
    stream.write_all(header.as_bytes()).ok();
    stream.write_all(&data).ok();
}
