use std::fs::{File, OpenOptions};
use std::io::{self, Read, Seek, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use age_core::format::Stanza;
use base64::Engine;
use base64::prelude::BASE64_STANDARD_NO_PAD as BASE64;
use serde::{Deserialize, Serialize};

use crate::encryption::files::failed;

const EXTENSION: &str = "held";

/// What an opened file's copy came from, and how to lock it again.
#[derive(Serialize, Deserialize)]
pub struct Claim {
    pub encrypted: PathBuf,
    pub plain: PathBuf,
    pub editable: bool,
    pub token: Option<String>,
    pub header: Vec<StoredStanza>,
}

#[derive(Serialize, Deserialize)]
pub struct StoredStanza {
    tag: String,
    args: Vec<String>,
    body: String,
}

impl StoredStanza {
    pub fn of(stanza: &Stanza) -> Self {
        Self {
            tag: stanza.tag.clone(),
            args: stanza.args.clone(),
            body: BASE64.encode(&stanza.body),
        }
    }
}

pub fn stanzas(header: &[StoredStanza]) -> Vec<Stanza> {
    header
        .iter()
        .filter_map(|stored| {
            Some(Stanza {
                tag: stored.tag.clone(),
                args: stored.args.clone(),
                body: BASE64.decode(&stored.body).ok()?,
            })
        })
        .collect()
}

pub fn path_of(folder: &Path) -> PathBuf {
    folder.with_extension(EXTENSION)
}

fn locked(file: &File, wait: bool) -> bool {
    let operation = if wait {
        libc::LOCK_EX
    } else {
        libc::LOCK_EX | libc::LOCK_NB
    };
    unsafe { libc::flock(file.as_raw_fd(), operation) == 0 }
}

/// A claim this process holds the lock of.
pub struct Claimed {
    pub folder: PathBuf,
    pub plain: PathBuf,
    pub file: File,
    pub claim: Option<Claim>,
}

impl Claimed {
    pub fn new(folder: &Path, plain: &Path) -> io::Result<Self> {
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(path_of(folder))?;
        if !locked(&file, true) {
            return Err(io::Error::last_os_error());
        }
        Ok(Self {
            folder: folder.to_path_buf(),
            plain: plain.to_path_buf(),
            file,
            claim: None,
        })
    }

    pub fn write(&mut self, claim: Claim) -> Result<(), String> {
        let text = serde_json::to_vec(&claim).map_err(|error| error.to_string())?;
        self.file.set_len(0).map_err(failed)?;
        self.file.rewind().map_err(failed)?;
        self.file.write_all(&text).map_err(failed)?;
        self.file.sync_all().map_err(failed)?;
        self.claim = Some(claim);
        Ok(())
    }

    /// The claim handed to a holder, already locked.
    pub fn read(mut file: File) -> Result<Self, String> {
        let mut text = Vec::new();
        file.rewind().map_err(failed)?;
        file.read_to_end(&mut text).map_err(failed)?;
        let claim: Claim = serde_json::from_slice(&text).map_err(|error| error.to_string())?;
        Ok(Self {
            folder: claim.plain.parent().unwrap_or(&claim.plain).to_path_buf(),
            plain: claim.plain.clone(),
            file,
            claim: Some(claim),
        })
    }

    /// The claim at `path` when nobody holds it any more.
    pub fn abandoned(path: &Path) -> Option<Self> {
        if path
            .extension()
            .is_none_or(|extension| extension != EXTENSION)
        {
            return None;
        }
        let mut file = OpenOptions::new().read(true).open(path).ok()?;
        if !locked(&file, false) {
            return None;
        }
        let mut text = Vec::new();
        let claim = file
            .read_to_end(&mut text)
            .ok()
            .and_then(|_| serde_json::from_slice::<Claim>(&text).ok());
        let folder = path.with_extension("");
        Some(Self {
            plain: claim
                .as_ref()
                .map_or_else(|| folder.clone(), |claim| claim.plain.clone()),
            folder,
            file,
            claim,
        })
    }
}
