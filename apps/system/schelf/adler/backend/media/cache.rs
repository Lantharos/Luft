use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::PathBuf;
use std::time::Duration;

use luft_software::http;

const KEPT: Duration = Duration::from_secs(7 * 24 * 60 * 60);

/// Where a picture or video of the store is kept, after downloading it if need be.
pub fn fetch(url: &str) -> Option<PathBuf> {
    let folder = gio::glib::user_cache_dir().join("com.lantharos.schelf/art");
    let mut hash = DefaultHasher::new();
    url.hash(&mut hash);
    let suffix = if url.ends_with(".svg") {
        "svg"
    } else {
        "image"
    };
    let path = folder.join(format!("{:016x}.{suffix}", hash.finish()));
    let age = path
        .metadata()
        .and_then(|file| file.modified())
        .ok()
        .and_then(|changed| changed.elapsed().ok());
    if age.is_some_and(|age| age < KEPT) {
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
