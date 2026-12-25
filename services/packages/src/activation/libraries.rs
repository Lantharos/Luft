use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};
use luft_storage::encrypted_homes;

use super::{RUNTIME, linked, mounts};
use crate::command::run;

const CACHE: &str = "/etc/ld.so.cache";

fn uncover() -> Result<()> {
    let ours = Path::new("/luft/system-packages/ld.so.cache");
    for mount in mounts::all()? {
        if mount.target == Path::new(CACHE) && mount.root.starts_with(ours) {
            mounts::detach(&mount.target)?;
        }
    }
    Ok(())
}

/// The cache for the system with the linked packages, which is kept with their build: making it
/// reads every library, and it stays the same for as long as `/etc` is the image's.
fn kept() -> Result<PathBuf> {
    let kept = linked()
        .context("No system packages are linked")?
        .join("ld.so.cache");
    if !kept.exists() {
        let partial = kept.with_extension("new");
        run(Command::new("ldconfig").args(["-X", "-C"]).arg(&partial))?;
        fs::rename(&partial, &kept)?;
    }
    Ok(kept)
}

/// Makes the cache of shared libraries cover the packages' own. Where `/etc` has the signed
/// image's, one that covers both is mounted over it.
pub fn cache() -> Result<()> {
    if !encrypted_homes() {
        return run(&mut Command::new("ldconfig")).map(drop);
    }
    fs::create_dir_all(RUNTIME)?;
    fs::set_permissions(RUNTIME, fs::Permissions::from_mode(0o755))?;
    let next = Path::new(RUNTIME).join("ld.so.cache.next");
    let active = Path::new(RUNTIME).join("ld.so.cache");
    fs::copy(kept()?, &next)?;
    run(Command::new("chcon")
        .arg(format!("--reference={CACHE}"))
        .arg(&next))?;
    fs::rename(&next, &active)?;
    uncover()?;
    mounts::cover(&active, Path::new(CACHE))
}

pub fn uncache() -> Result<()> {
    if !encrypted_homes() {
        return run(&mut Command::new("ldconfig")).map(drop);
    }
    uncover()?;
    let _ = fs::remove_file(Path::new(RUNTIME).join("ld.so.cache"));
    Ok(())
}
