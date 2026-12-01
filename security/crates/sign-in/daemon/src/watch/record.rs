use std::fs;
use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

const FOLDER: &str = "/run/luft-sign-in/signed-in";

/// What someone last signed in or unlocked with, kept until the computer
/// restarts so a service that started again can watch it again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SignedIn {
    SecurityKey {
        id: String,
        node: String,
        device: String,
    },
    SmartCard {
        id: String,
        reader: String,
    },
}

fn path(uid: u32) -> PathBuf {
    PathBuf::from(FOLDER).join(format!("{uid}.json"))
}

pub fn save(uid: u32, signed_in: &SignedIn) -> io::Result<()> {
    let path = path(uid);
    let staging = path.with_extension("new");
    fs::write(
        &staging,
        serde_json::to_vec(signed_in).map_err(io::Error::other)?,
    )?;
    fs::rename(staging, path)
}

pub fn load(uid: u32) -> Option<SignedIn> {
    serde_json::from_slice(&fs::read(path(uid)).ok()?).ok()
}

pub fn forget(uid: u32) {
    let _ = fs::remove_file(path(uid));
}

pub fn all() -> Vec<(u32, SignedIn)> {
    fs::read_dir(FOLDER)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let uid = entry
                .file_name()
                .to_str()?
                .strip_suffix(".json")?
                .parse()
                .ok()?;
            Some((uid, load(uid)?))
        })
        .collect()
}
