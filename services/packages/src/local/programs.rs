use std::ffi::CString;
use std::fs;
use std::os::unix::fs::DirBuilderExt;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result};
use luft_storage::MACHINE;
use rustix::mount::{MountFlags, mount};

use crate::activation::{RUNTIME, mounts};
use crate::state::footprint::remove;
use luft_command::run;

const PROGRAMS: &str = "/usr/local";
const OWN: &str = "var/usrlocal";
const WORK: &str = "var/lib/luft/usrlocal-work";
const NAME: &str = "luft-local-programs";

/// Takes away what [`cover`] mounted, before the system extensions change.
pub fn uncover() -> Result<()> {
    if mounts::all()?
        .iter()
        .any(|mount| mount.target == Path::new(PROGRAMS))
    {
        mounts::detach(Path::new(PROGRAMS))?;
    }
    Ok(())
}

/// A system extension with files in `/usr/local` puts a folder in place of the link to the
/// administrator's own. This shows both there, and what's installed there stays theirs.
pub fn cover() -> Result<()> {
    let own = Path::new(MACHINE).join(OWN);
    if Path::new(PROGRAMS).symlink_metadata()?.is_symlink() || !own.is_dir() {
        return Ok(());
    }
    let extensions = Path::new(RUNTIME).join("usrlocal");
    remove(&extensions)?;
    fs::create_dir_all(RUNTIME)?;
    run(Command::new("cp")
        .arg("--archive")
        .args([Path::new(PROGRAMS), &extensions]))?;
    let work = Path::new(MACHINE).join(WORK);
    fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(&work)?;
    let layers = CString::new(format!(
        "lowerdir={},upperdir={},workdir={}",
        extensions.display(),
        own.display(),
        work.display()
    ))?;
    mount(
        NAME,
        PROGRAMS,
        "overlay",
        MountFlags::NODEV,
        layers.as_c_str(),
    )
    .context("Showing the administrator's programs beside an extension's")
}
