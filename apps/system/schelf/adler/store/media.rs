use std::collections::HashSet;
use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::PathBuf;
use std::time::Duration;

use luft_software::http;
use serde_json::json;

use crate::Sender;

fn bundled(url: &str) -> Option<(&'static str, &'static [u8])> {
    include!(concat!(env!("OUT_DIR"), "/art.rs"))
}

fn cache(url: &str) -> Option<PathBuf> {
    let dir = gio::glib::user_cache_dir().join("com.lantharos.schelf/art");
    if url.starts_with("bundled:") {
        let (name, bytes) = bundled(url)?;
        let path = dir.join(name);
        if path.is_file() {
            return Some(path);
        }
        return save(path, bytes);
    }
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

pub fn loader(out: Sender) -> impl FnMut(String) {
    let (tx, rx) = async_channel::unbounded::<String>();
    for _ in 0..4 {
        let queue = rx.clone();
        let out = out.clone();
        std::thread::spawn(move || {
            while let Ok(url) = queue.recv_blocking() {
                if let Some(path) = cache(&url) {
                    out.send("schelf.image", &json!({"url":url,"path":path}));
                }
            }
        });
    }
    let mut seen = HashSet::new();
    move |url: String| {
        let host = url
            .strip_prefix("https://")
            .and_then(|s| s.split('/').next());
        if (url.starts_with("bundled:")
            || matches!(
                host,
                Some(
                    "dl.schelf.store"
                        | "schelf.store"
                        | "flathub.org"
                        | "dl.flathub.org"
                        | "images.schelf.store"
                )
            ))
            && seen.insert(url.clone())
        {
            let _ = tx.try_send(url);
        }
    }
}
