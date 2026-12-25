use std::fs::{self, File};
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result};

use super::system::linked;
use super::{RUNTIME, mounts};
use luft_command::run;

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

fn keep(cache: &Path, kept: &Path) -> Result<()> {
    let partial = kept.with_extension("new");
    fs::copy(cache, &partial)?;
    File::open(&partial)?.sync_all()?;
    fs::rename(&partial, kept)?;
    Ok(())
}

/// Mounts a cache of shared libraries that covers the packages' own over the signed image's.
/// It's kept with the build, since making it reads every library and it stays the same for as
/// long as `/etc` is the image's.
pub fn cache() -> Result<()> {
    fs::create_dir_all(RUNTIME)?;
    fs::set_permissions(RUNTIME, fs::Permissions::from_mode(0o755))?;
    let next = Path::new(RUNTIME).join("ld.so.cache.next");
    let active = Path::new(RUNTIME).join("ld.so.cache");
    let kept = linked()
        .context("No system packages are linked")?
        .join("ld.so.cache");
    if kept.exists() {
        fs::copy(&kept, &next)?;
    } else {
        run(Command::new("ldconfig").args(["-X", "-C"]).arg(&next))?;
        if let Err(error) = keep(&next, &kept) {
            eprintln!("Keeping the cache of shared libraries: {error:#}");
        }
    }
    run(Command::new("chcon")
        .arg(format!("--reference={CACHE}"))
        .arg(&next))?;
    fs::rename(&next, &active)?;
    uncover()?;
    mounts::cover(&active, Path::new(CACHE))
}

pub fn uncache() -> Result<()> {
    uncover()?;
    let _ = fs::remove_file(Path::new(RUNTIME).join("ld.so.cache"));
    Ok(())
}
