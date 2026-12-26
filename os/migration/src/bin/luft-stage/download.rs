use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail, ensure};
use luft_variant::policy;
use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

use super::{Args, Obstacle, REPOSITORY};

const FOLDER: &str = ".luft-download";
const POLICY: &str = include_str!("../../../../image/files/etc/containers/policy.json");
const TICK: Duration = Duration::from_secs(1);
/// How long nothing may arrive before the connection counts as lost.
const PATIENCE: Duration = Duration::from_secs(180);

#[derive(Deserialize)]
struct Blob {
    digest: String,
    size: u64,
}

#[derive(Deserialize)]
struct Manifest {
    config: Blob,
    layers: Vec<Blob>,
}

/// A system on its way from the registry. Layers that arrived stay for the next attempt.
pub(super) struct Download {
    folder: PathBuf,
}

/// Whether NetworkManager found out that the internet can't be reached from
/// here, or only through a page to sign in at first.
fn offline() -> Result<bool> {
    let output = Command::new("/usr/bin/busctl")
        .args([
            "call",
            "org.freedesktop.NetworkManager",
            "/org/freedesktop/NetworkManager",
            "org.freedesktop.NetworkManager",
            "CheckConnectivity",
        ])
        .output()?;
    Ok(matches!(
        output.stdout.as_slice(),
        b"u 1\n" | b"u 2\n" | b"u 3\n"
    ))
}

fn hash(digest: &str) -> Result<&str> {
    digest
        .strip_prefix("sha256:")
        .filter(|hash| hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()))
        .context("Expected a SHA-256 digest")
}

/// What the files in a folder take up. They may come and go while it's read.
fn size(folder: &Path) -> Result<u64> {
    let entries = match fs::read_dir(folder) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(0),
        entries => entries?,
    };
    let mut total = 0;
    for entry in entries {
        match entry?.metadata() {
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            info => total += info.map(|info| if info.is_file() { info.len() } else { 0 })?,
        }
    }
    Ok(total)
}

/// How much of the drive an unfinished download holds.
pub(super) fn held(mount: &Path) -> Result<u64> {
    let folder = mount.join(FOLDER);
    let mut total = 0;
    if folder.try_exists()? {
        for entry in fs::read_dir(folder)? {
            let path = entry?.path();
            total += size(&path)? + size(&path.join("blobs/sha256"))?;
        }
    }
    Ok(total)
}

fn discard(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        result => Ok(result?),
    }
}

fn intact(path: &Path, hash: &str) -> Result<bool> {
    let mut file = match File::open(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(false),
        file => file?,
    };
    let mut digest = Sha256::new();
    let mut buffer = vec![0; 1 << 20];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        digest.update(&buffer[..read]);
    }
    let found: [u8; 32] = digest.finalize().into();
    Ok(luft_meet::resize::deployment_sha256(&found) == hash)
}

impl Download {
    pub fn open(mount: &Path, digest: &str) -> Result<Self> {
        let downloads = mount.join(FOLDER);
        let folder = downloads.join(hash(digest)?);
        fs::DirBuilder::new()
            .mode(0o700)
            .recursive(true)
            .create(&folder)?;
        let info = downloads.symlink_metadata()?;
        ensure!(
            info.is_dir() && info.uid() == 0 && info.mode() & 0o077 == 0,
            "Expected a private download folder"
        );
        for entry in fs::read_dir(&downloads)? {
            let path = entry?.path();
            if path != folder {
                fs::remove_dir_all(path)?;
            }
        }
        for entry in fs::read_dir(&folder)? {
            let entry = entry?;
            if entry
                .file_name()
                .as_encoded_bytes()
                .starts_with(b"oci-put-blob")
            {
                fs::remove_file(entry.path())?;
            }
        }
        Ok(Self { folder })
    }

    fn blobs(&self) -> PathBuf {
        self.folder.join("blobs/sha256")
    }

    pub fn reference(&self) -> String {
        format!("oci:{}", self.folder.display())
    }

    fn arrived(&self) -> Result<u64> {
        Ok(size(&self.folder)? + size(&self.blobs())?)
    }

    fn copy(
        &self,
        source: &str,
        policy: &Path,
        total: u64,
        progress: &mut dyn FnMut(u8) -> Result<()>,
    ) -> Result<()> {
        let mut child = Command::new("/usr/bin/skopeo")
            .stdin(Stdio::null())
            .arg("--policy")
            .arg(policy)
            .args([
                "copy",
                "--quiet",
                "--retry-times",
                "3",
                "--preserve-digests",
                "--remove-signatures",
                source,
                &self.reference(),
            ])
            .spawn()?;
        let mut follow = || -> Result<bool> {
            let mut shown = None;
            let (mut last, mut since) = (0, Instant::now());
            loop {
                if let Some(status) = child.try_wait()? {
                    return Ok(status.success());
                }
                let arrived = self.arrived()?;
                if arrived != last {
                    (last, since) = (arrived, Instant::now());
                } else if since.elapsed() > PATIENCE {
                    bail!(Obstacle::Offline);
                }
                let percent = (arrived * 100 / total.max(1)).min(99) as u8;
                if shown != Some(percent) {
                    progress(percent)?;
                    shown = Some(percent);
                }
                thread::sleep(TICK);
            }
        };
        let result = follow();
        if result.is_err() {
            child.kill()?;
            child.wait()?;
        }
        if !result? {
            if offline()? {
                bail!(Obstacle::Offline);
            }
            bail!("Could not download the selected Luft image");
        }
        Ok(())
    }

    /// Checks what arrived, and drops what a power cut damaged so that it's fetched again.
    fn verify(&self, digest: &str) -> Result<bool> {
        let index: Value = serde_json::from_slice(&fs::read(self.folder.join("index.json"))?)?;
        ensure!(
            index.pointer("/manifests/0/digest").and_then(Value::as_str) == Some(digest)
                && index.pointer("/manifests/1").is_none(),
            "Could not verify the selected Luft image"
        );
        let blobs = self.blobs();
        let manifest = blobs.join(hash(digest)?);
        if !intact(&manifest, hash(digest)?)? {
            discard(&manifest)?;
            return Ok(false);
        }
        let manifest: Manifest = serde_json::from_slice(&fs::read(manifest)?)?;
        let mut whole = true;
        for blob in manifest.layers.iter().chain([&manifest.config]) {
            let hash = hash(&blob.digest)?;
            if !intact(&blobs.join(hash), hash)? {
                discard(&blobs.join(hash))?;
                whole = false;
            }
        }
        Ok(whole)
    }

    pub fn fetch(
        &self,
        args: &Args,
        work: &Path,
        progress: &mut dyn FnMut(u8) -> Result<()>,
    ) -> Result<()> {
        let source = format!("docker://{REPOSITORY}@{}", args.digest);
        let rules = policy::strict(&serde_json::from_str(POLICY)?, REPOSITORY)?;
        let policy = work.join("policy.json");
        fs::write(&policy, serde_json::to_vec(&rules)?)?;
        let listed = Command::new("/usr/bin/skopeo")
            .args(["inspect", "--retry-times", "3", "--raw", &source])
            .stderr(Stdio::inherit())
            .output()?;
        if !listed.status.success() && offline()? {
            bail!(Obstacle::Offline);
        }
        let manifest: Manifest = serde_json::from_slice(&checked(listed)?)?;
        let total =
            manifest.config.size + manifest.layers.iter().map(|blob| blob.size).sum::<u64>();
        self.copy(&source, &policy, total, progress)?;
        if !self.verify(&args.digest)? {
            self.copy(&source, &policy, total, progress)?;
            ensure!(
                self.verify(&args.digest)?,
                "The downloaded system is damaged"
            );
        }
        self.check_layout()
    }

    fn check_layout(&self) -> Result<()> {
        let inspect = Command::new("/usr/bin/skopeo")
            .args(["inspect", "--config", &self.reference()])
            .stderr(Stdio::inherit())
            .output()?;
        let config: Value = serde_json::from_slice(&checked(inspect)?)?;
        let layouts = config
            .pointer("/config/Labels/com.lantharos.storage-layouts")
            .and_then(Value::as_str)
            .context("Missing storage support label")?;
        ensure!(
            layouts
                .split_ascii_whitespace()
                .any(|name| name == "account-v2"),
            "The selected system cannot open encrypted homes"
        );
        Ok(())
    }

    pub fn remove(self) -> Result<()> {
        Ok(fs::remove_dir_all(
            self.folder.parent().context("Missing download folder")?,
        )?)
    }
}

fn checked(output: Output) -> Result<Vec<u8>> {
    ensure!(
        output.status.success(),
        "Cannot inspect the selected Luft image"
    );
    Ok(output.stdout)
}
