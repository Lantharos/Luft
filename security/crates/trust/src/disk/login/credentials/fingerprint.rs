use std::fs::{self, File};
use std::io::Read;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};
use sha2::{Digest, Sha256};

use super::devices;
use crate::disk::login::account::{Account, PRIVATE, private_dir};
use crate::disk::login::partition::device;
use crate::disk::login::storage;
use crate::disk::unlock::account::{self, DiskKeys};
use crate::disk::unlock::startup;
use crate::disk::{home, layout};
use crate::paths;
use crate::system::host::{blocks, command::Tool, uuid};
use crate::system::secrets::{creds, secret::Secret};

pub(in crate::disk::login) const FACTOR: &str = "fingerprint";
const READY: &str = "/run/trustd/fingerprints";

fn templates(owner: &Account) -> Result<[u8; 32]> {
    let base = Path::new(home::STATE).join("state/os/default/var/lib/fprint");
    let root = base.join(&owner.user);
    ensure!(
        root.canonicalize()? == root && root.parent() == Some(&base),
        "Invalid fingerprint directory"
    );
    let info = root.metadata()?;
    ensure!(
        info.is_dir() && info.uid() == 0 && info.mode() & 0o022 == 0,
        "Unsafe fingerprint directory"
    );
    let mut files = Vec::new();
    let mut dirs = vec![root.clone()];
    while let Some(dir) = dirs.pop() {
        for entry in fs::read_dir(dir)? {
            let path = entry?.path();
            let info = path.symlink_metadata()?;
            ensure!(
                info.uid() == 0 && info.mode() & 0o022 == 0,
                "Unsafe fingerprint file"
            );
            if info.is_dir() {
                dirs.push(path);
            } else {
                ensure!(
                    info.is_file() && info.nlink() == 1,
                    "Invalid fingerprint file"
                );
                files.push(path);
            }
        }
    }
    ensure!(!files.is_empty(), "Enroll a fingerprint first");
    files.sort();
    let mut hash = Sha256::new();
    for file in files {
        let name = file.strip_prefix(&root)?.as_os_str().as_encoded_bytes();
        hash.update((name.len() as u64).to_le_bytes());
        hash.update(name);
        let mut contents = Sha256::new();
        let mut input = File::open(file)?;
        let mut buffer = [0; 8192];
        loop {
            let count = input.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            contents.update(&buffer[..count]);
        }
        hash.update(contents.finalize());
    }
    Ok(hash.finalize().into())
}

fn sealed(owner: &Account) -> PathBuf {
    Path::new(PRIVATE).join(format!("{}.fingerprint", owner.id))
}

fn ready(owner: &Account) -> PathBuf {
    Path::new(READY).join(owner.uid.to_string())
}

fn name(owner: &Account) -> String {
    format!("luft.fingerprint.{}.{}.{}", owner.id, owner.uid, owner.user)
}

pub(in crate::disk::login) fn forget(owner: &Account) -> Result<()> {
    for file in [ready(owner), sealed(owner)] {
        if file.try_exists()? {
            fs::remove_file(file)?;
        }
    }
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

pub(in crate::disk::login) fn change(
    owner: &Account,
    password: &Secret,
    enable: bool,
) -> Result<()> {
    owner.confirm(password)?;
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    ensure!(
        owner.trusted_startup && owner.active()?,
        "Trusted startup required"
    );

    if !enable {
        forget(owner)?;
        return account::detach(&owner.image(), &owner.id, FACTOR);
    }
    ensure!(
        startup::verified(&partition)?,
        "Restart with trusted startup first"
    );
    storage::check_fingerprints()?;
    let mount = home::home(&owner.id).0;
    ensure!(
        !devices::pending_rotation(Path::new(&mount)).try_exists()?,
        "Sign in with your password first"
    );
    let enrollment_key = devices::enrollment_home_key(owner, Path::new(&mount))?;
    let mut bytes = templates(owner)?.to_vec();
    bytes.resize(64, 0);
    getrandom::fill(&mut bytes[32..])?;
    let keys = DiskKeys::from_seed(&owner.id, &Secret::new(bytes[32..].to_vec()), FACTOR)?;
    let payload = Secret::new(bytes);
    let staging = tempfile::tempdir_in(PRIVATE)?;
    let blob = staging.path().join(FACTOR);
    creds::seal(
        &name(owner),
        &payload,
        creds::Protection::SignedStartup,
        &blob,
    )?;
    File::open(&blob)?.sync_all()?;
    forget(owner)?;
    account::detach(&owner.image(), &owner.id, FACTOR)?;
    account::attach(
        &owner.image(),
        &owner.id,
        FACTOR,
        &enrollment_key,
        &keys.home,
    )?;
    fs::rename(blob, sealed(owner))?;
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

fn derive(owner: &Account, payload: &Secret) -> Result<DiskKeys> {
    let bytes = payload.bytes();
    ensure!(
        bytes.len() == 64 && bytes[..32] == templates(owner)?,
        "Fingerprint enrollment changed"
    );
    DiskKeys::from_seed(&owner.id, &Secret::new(bytes[32..].to_vec()), FACTOR)
}

fn prepare_one(id: &str) -> Result<()> {
    let owner = Account::saved(id)?;
    ensure!(
        owner.id == id && owner.trusted_startup && owner.uid >= 1000,
        "Invalid fingerprint account"
    );
    let payload = creds::unseal(&name(&owner), &sealed(&owner))?;
    derive(&owner, &payload)?;
    if blocks::mount_at(READY).is_none() {
        paths::ensure_private(READY)?;
        Tool::new("mount")
            .args([
                "-t",
                "tmpfs",
                "-o",
                "nodev,nosuid,noexec,noswap,mode=0700,size=1M",
                "tmpfs",
                READY,
            ])
            .status()?;
    }
    private_dir(Path::new(READY))?;
    paths::write_private(&ready(&owner), payload.bytes())?;
    Ok(())
}

pub(in crate::disk::login) fn prepare(partition: &Path) -> Result<()> {
    if !startup::verified(partition)? || blocks::mount_at(home::STATE).is_some() {
        return Ok(());
    }
    home::mount_prepared()?;
    let result = (|| -> Result<()> {
        private_dir(Path::new(PRIVATE))?;
        for entry in fs::read_dir(PRIVATE)? {
            let file = entry?;
            let name = file.file_name();
            if file.file_type()?.is_file()
                && let Some(id) = name.to_str().and_then(|s| s.strip_suffix(".fingerprint"))
                && uuid::is_uuid(id)
                && let Err(error) = prepare_one(id)
            {
                eprintln!("Fingerprint unavailable: {error:#}");
            }
        }
        Ok(())
    })();
    if blocks::mount_at(READY).is_none() {
        Tool::new("umount").arg(home::STATE).status()?;
    }
    result
}

pub(in crate::disk::login) fn connect(owner: &Account) -> Result<()> {
    if owner.trusted_startup && ready(owner).try_exists()? {
        let _lock = layout::wait_claim()?;
        owner.verify()?;
        storage::attach_fingerprints()?;
    }
    Ok(())
}

pub(in crate::disk::login) fn keys(owner: &Account, partition: &Path) -> Result<DiskKeys> {
    ensure!(
        owner.trusted_startup && startup::verified(partition)?,
        "Trusted startup required"
    );
    owner.verify()?;
    storage::check_fingerprints()?;
    private_dir(Path::new(READY))?;
    derive(owner, &Secret::new(fs::read(ready(owner))?))
}
