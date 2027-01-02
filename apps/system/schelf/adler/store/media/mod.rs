mod clip;
mod decode;
mod tint;

use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::time::Duration;

use luft_software::http;
use serde_json::{Value, json};

use crate::Sender;
use clip::Clips;

const HOSTS: [&str; 5] = [
    "dl.schelf.store",
    "schelf.store",
    "flathub.org",
    "dl.flathub.org",
    "images.schelf.store",
];

fn cache(url: &str) -> Option<PathBuf> {
    let dir = gio::glib::user_cache_dir().join("com.lantharos.schelf/art");
    let mut hash = DefaultHasher::new();
    url.hash(&mut hash);
    let suffix = if url.ends_with(".svg") {
        "svg"
    } else {
        "image"
    };
    let path = dir.join(format!("{:016x}.{suffix}", hash.finish()));
    if path
        .metadata()
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|at| at.elapsed().ok())
        .is_some_and(|age| age < Duration::from_secs(604800))
    {
        return Some(path);
    }
    save(path, &http::bytes(url).ok()?)
}

fn save(path: PathBuf, bytes: &[u8]) -> Option<PathBuf> {
    fs::create_dir_all(path.parent()?).ok()?;
    let staging = path.with_extension(format!("{}.part", std::process::id()));
    fs::write(&staging, bytes).ok()?;
    fs::rename(staging, &path).ok()?;
    Some(path)
}

enum Wanted {
    Picture(String),
    Tint(String),
}

fn answer(out: &Sender, wanted: Wanted) {
    match wanted {
        Wanted::Picture(url) => {
            if let Some(path) = cache(&url) {
                let size = luft_app::thumbnails::dimensions(&path);
                out.send("schelf.image", &json!({"url":url,"path":path,"size":size}));
            }
        }
        Wanted::Tint(url) => {
            let file = if url.starts_with('/') {
                Some(PathBuf::from(&url))
            } else {
                cache(&url)
            };
            let hue = file.and_then(|path| tint::hue(&path));
            out.send("schelf.tint", &json!({"url":url,"hue":hue}));
        }
    }
}

fn known(url: &str) -> bool {
    let host = url
        .strip_prefix("https://")
        .and_then(|rest| rest.split('/').next());
    host.is_some_and(|host| HOSTS.contains(&host))
}

/// Decodes a video for the Schelf that started this one, when that's all it's for.
pub fn decoding() -> Option<Result<(), adler::shell::Error>> {
    let mut arguments = std::env::args_os().skip(1);
    let file = (arguments.next()? == decode::MODE).then(|| arguments.next())??;
    Some(decode::run(Path::new(&file)))
}

pub fn loader(out: Sender) -> impl FnMut(&str, Value) {
    let mut clips = Clips::new(out.clone());
    let (tx, rx) = async_channel::unbounded::<Wanted>();
    for _ in 0..4 {
        let queue = rx.clone();
        let out = out.clone();
        std::thread::spawn(move || {
            while let Ok(wanted) = queue.recv_blocking() {
                answer(&out, wanted);
            }
        });
    }
    move |topic, arg| {
        let url = arg.as_str().map(str::to_owned);
        if topic == "schelf.clip" {
            return clips.play(url);
        }
        let Some(url) = url else { return };
        if topic == "schelf.tint" {
            if known(&url) || url.starts_with('/') {
                let _ = tx.try_send(Wanted::Tint(url));
            }
        } else if known(&url) {
            let _ = tx.try_send(Wanted::Picture(url));
        }
    }
}
