use std::collections::BTreeMap;
use std::path::Path;

use anyhow::{Context, Result};
use serde::Deserialize;

use crate::disk::SystemDisk;
use crate::disk::unlock::keys;
use crate::paths;
use crate::system::host::blocks;
use crate::system::host::command::Tool;
use crate::system::secrets::scratch::Scratch;
use crate::system::secrets::secret::Secret;

pub const CIPHER: [&str; 4] = ["--cipher", "aes-xts-plain64", "--key-size", "512"];

pub const SYSTEMD_CRYPTSETUP: &str = "/usr/bin/systemd-cryptsetup";
const COPIED_HEADER: &str = "/run/trustd/copied-header";
const ROOT_MAPPING: &str = "root";

#[derive(Deserialize)]
struct Metadata {
    #[serde(default)]
    keyslots: BTreeMap<String, Keyslot>,
    #[serde(default)]
    tokens: BTreeMap<String, Token>,
    #[serde(default)]
    segments: BTreeMap<String, Segment>,
    #[serde(default)]
    config: Config,
}

#[derive(Deserialize, Default)]
struct Config {
    #[serde(default)]
    flags: Vec<String>,
}

#[derive(Deserialize)]
struct Keyslot {
    #[serde(rename = "type")]
    kind: String,
    mode: Option<String>,
}

#[derive(Deserialize, Clone)]
pub struct Token {
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub keyslots: Vec<String>,
    #[serde(rename = "tpm2-pin", default)]
    pub tpm2_pin: bool,
    #[serde(rename = "tpm2-pcrs", default)]
    pub tpm2_pcrs: Vec<u32>,
    #[serde(rename = "tpm2_pubkey_pcrs", default)]
    pub signed_pcrs: Vec<u32>,
    #[serde(default)]
    pub filesystem: String,
    #[serde(default, rename = "luft-account")]
    pub account: String,
    #[serde(default, rename = "luft-device")]
    pub device: String,
    #[serde(default)]
    pub key: String,
}

#[derive(Deserialize)]
struct Segment {
    #[serde(rename = "type")]
    kind: String,
    offset: String,
    size: String,
    #[serde(default)]
    flags: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Direction {
    Encrypt,
    Decrypt,
    NewKey,
}

#[derive(Clone)]
pub struct Header {
    pub uuid: String,
    pub keyslots: Vec<u32>,
    pub tokens: Vec<(u32, Token)>,
    pub flags: Vec<String>,
    pub reencrypting: Option<Direction>,
    pub done: f64,
}

pub const TPM2: &str = "systemd-tpm2";
pub const RECOVERY: &str = "systemd-recovery";
pub const FIDO2: &str = "systemd-fido2";

impl Header {
    pub fn has(&self, kind: &str) -> bool {
        self.tokens.iter().any(|(_, token)| token.kind == kind)
    }

    pub fn tpm_pin(&self) -> bool {
        self.tokens
            .iter()
            .any(|(_, token)| token.kind == TPM2 && token.tpm2_pin)
    }

    pub fn slots_of(&self, kind: &str) -> Vec<u32> {
        self.tokens
            .iter()
            .filter(|(_, token)| token.kind == kind)
            .flat_map(|(_, token)| token.keyslots.iter().filter_map(|slot| slot.parse().ok()))
            .collect()
    }

    pub fn passphrase_slots(&self) -> Vec<u32> {
        let claimed: Vec<u32> = self
            .tokens
            .iter()
            .flat_map(|(_, token)| token.keyslots.iter().filter_map(|slot| slot.parse().ok()))
            .collect();
        self.keyslots
            .iter()
            .copied()
            .filter(|slot| !claimed.contains(slot))
            .collect()
    }

    pub fn free_slot(&self) -> Result<u32> {
        (0..32)
            .find(|slot| !self.keyslots.contains(slot))
            .context("The encrypted volume has no free keyslots")
    }
}

fn number(text: &str) -> Option<u64> {
    text.parse().ok()
}

fn progress(segments: &BTreeMap<String, Segment>, direction: Direction, device_size: u64) -> f64 {
    let wanted = match direction {
        Direction::Encrypt => "crypt",
        Direction::Decrypt => "linear",
        Direction::NewKey => return 0.0,
    };
    let mut done = 0u64;
    let mut data_start = u64::MAX;
    for segment in segments.values().filter(|segment| segment.flags.is_empty()) {
        let offset = number(&segment.offset).unwrap_or(0);
        data_start = data_start.min(offset);
        if segment.kind == wanted {
            done += number(&segment.size).unwrap_or_else(|| device_size.saturating_sub(offset));
        }
    }
    let total = device_size.saturating_sub(if data_start == u64::MAX {
        0
    } else {
        data_start
    });
    if total == 0 {
        0.0
    } else {
        (done as f64 / total as f64).clamp(0.0, 1.0)
    }
}

pub fn read(device: &Path, detached: Option<&Path>, device_size: u64) -> Result<Option<Header>> {
    let with_header = |tool: Tool| match detached {
        Some(header) => tool.arg("--header").arg(header),
        None => tool,
    };
    let source = detached.unwrap_or(device);
    if !Tool::new("cryptsetup")
        .args(["isLuks", "--type", "luks2"])
        .arg(source)
        .succeeds()
    {
        return Ok(None);
    }
    let json = with_header(Tool::new("cryptsetup").args(["luksDump", "--dump-json-metadata"]))
        .arg(device)
        .output()?;
    let metadata: Metadata = serde_json::from_str(&json)?;
    let uuid = Tool::new("cryptsetup")
        .arg("luksUUID")
        .arg(source)
        .output()?;
    let reencrypting = metadata.keyslots.values().find_map(|slot| {
        (slot.kind == "reencrypt").then_some(match slot.mode.as_deref() {
            Some("decrypt") => Direction::Decrypt,
            Some("reencrypt") => Direction::NewKey,
            _ => Direction::Encrypt,
        })
    });
    Ok(Some(Header {
        uuid: uuid.trim().to_owned(),
        keyslots: metadata
            .keyslots
            .iter()
            .filter(|(_, slot)| slot.kind == "luks2")
            .filter_map(|(slot, _)| slot.parse().ok())
            .collect(),
        tokens: metadata
            .tokens
            .into_iter()
            .filter_map(|(id, token)| Some((id.parse().ok()?, token)))
            .collect(),
        flags: metadata.config.flags,
        done: reencrypting.map_or(1.0, |direction| {
            progress(&metadata.segments, direction, device_size)
        }),
        reencrypting,
    }))
}

pub fn copy_header(from: &Path, to: &Path) -> Result<()> {
    paths::ensure_private(paths::RUNTIME)?;
    let _ = std::fs::remove_file(COPIED_HEADER);
    Tool::new("cryptsetup")
        .args([
            "luksHeaderBackup",
            "--batch-mode",
            "--header-backup-file",
            COPIED_HEADER,
        ])
        .arg(from)
        .status()?;
    let restored = Tool::new("cryptsetup")
        .args([
            "luksHeaderRestore",
            "--batch-mode",
            "--header-backup-file",
            COPIED_HEADER,
        ])
        .arg(to)
        .status();
    let _ = std::fs::remove_file(COPIED_HEADER);
    restored
}

const FLAG_DISCARDS: &str = "allow-discards";
const FLAG_NO_READ_WQ: &str = "no-read-workqueue";
const FLAG_NO_WRITE_WQ: &str = "no-write-workqueue";

fn desired_flags(rotational: bool) -> &'static [&'static str] {
    if rotational {
        &[FLAG_DISCARDS]
    } else {
        &[FLAG_DISCARDS, FLAG_NO_READ_WQ, FLAG_NO_WRITE_WQ]
    }
}

fn cryptsetup_flag_args(rotational: bool) -> &'static [&'static str] {
    if rotational {
        &["--persistent", "--allow-discards"]
    } else {
        &[
            "--persistent",
            "--allow-discards",
            "--perf-no_read_workqueue",
            "--perf-no_write_workqueue",
        ]
    }
}

pub(crate) fn open_flags(device: &Path) -> &'static [&'static str] {
    if blocks::is_rotational_device(device) {
        &["--allow-discards"]
    } else {
        &[
            "--allow-discards",
            "--perf-no_read_workqueue",
            "--perf-no_write_workqueue",
        ]
    }
}

pub fn open_persistent(partition: &Path, mapping: &str, key: &Secret) -> Result<()> {
    let rotational = blocks::is_rotational_device(partition);
    Tool::new("cryptsetup")
        .arg("open")
        .args(cryptsetup_flag_args(rotational))
        .args(["--key-file", "-"])
        .arg(partition)
        .arg(mapping)
        .input(key)
        .status()
        .context("The encrypted disk couldn't be opened")
}

pub fn ensure_flags() -> Result<()> {
    let disk = SystemDisk::find()?;
    let Some(mapping) = disk.mapping.as_deref() else {
        return Ok(());
    };
    let Some(header) = disk.header()? else {
        return Ok(());
    };
    if header.reencrypting.is_some() {
        return Ok(());
    }
    let rotational = blocks::is_rotational(&disk.partition);
    if desired_flags(rotational)
        .iter()
        .all(|flag| header.flags.iter().any(|present| present == flag))
    {
        return Ok(());
    }
    let Some(key) = keys::escrowed() else {
        return Ok(());
    };
    Tool::new("cryptsetup")
        .arg("refresh")
        .args(cryptsetup_flag_args(rotational))
        .args(["--key-file", "-"])
        .arg(mapping)
        .input(&key)
        .status()
        .context("The encrypted disk's flags couldn't be updated")
}

/// Opens Luft's partition as the startup would. systemd measures the volume key by
/// opening the disk with that one key, which a disk between two volume keys can't
/// be, so `measured` is false while it gets a new one.
pub fn attach_root(partition: &Path, key: &Secret, measured: bool) -> Result<()> {
    let scratch = Scratch::empty()?;
    let key_file = scratch.write("key", key)?;
    let mut options = vec!["discard"];
    if !blocks::is_rotational_device(partition) {
        options.extend([FLAG_NO_READ_WQ, FLAG_NO_WRITE_WQ]);
    }
    if measured {
        options.push("tpm2-measure-pcr=yes");
    }
    Tool::new(SYSTEMD_CRYPTSETUP)
        .args(["attach", ROOT_MAPPING])
        .arg(partition)
        .arg(&key_file)
        .arg(options.join(","))
        .status()
        .context("Luft's partition couldn't be opened")?;
    Tool::new("udevadm")
        .args(["trigger", "--action=change", "--settle"])
        .arg(partition)
        .status()
}
