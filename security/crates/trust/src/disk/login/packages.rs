use std::fs::{self, DirBuilder};
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::Path;

use anyhow::{Result, ensure};

use super::home;
use crate::system::host::{blocks, command::Tool};

const STATE: &str = "/var/lib/luft/system-packages";
const CACHE: &str = "/var/cache/luft/system-packages";

fn folder(path: &Path, mode: u32) -> Result<()> {
    if !path.try_exists()? {
        DirBuilder::new().mode(mode).recursive(true).create(path)?;
    }
    let info = path.symlink_metadata()?;
    ensure!(
        info.is_dir()
            && info.uid() == 0
            && info.mode() & 0o022 == 0
            && path.canonicalize()? == path,
        "Unsafe system package folder"
    );
    Ok(())
}

fn attach(target: &str, mode: u32) -> Result<bool> {
    let path = Path::new(target);
    let source = Path::new(home::STATE)
        .join("state/os/default")
        .join(&target[1..]);
    folder(&source, mode)?;
    folder(path, mode)?;
    if blocks::mount_at(target).is_some() {
        let src = source.metadata()?;
        let dst = path.metadata()?;
        ensure!(
            src.dev() == dst.dev() && src.ino() == dst.ino(),
            "Unexpected system package mount"
        );
        return Ok(false);
    }
    ensure!(
        fs::read_dir(path)?.next().is_none(),
        "System package folder is not empty"
    );
    Tool::new("mount")
        .arg("--bind")
        .arg(source)
        .arg(target)
        .status()?;
    Ok(true)
}

pub(super) fn attach_storage() -> Result<()> {
    let attached = attach(CACHE, 0o700)?;
    if let Err(error) = attach(STATE, 0o755) {
        if attached {
            Tool::new("umount").arg(CACHE).status()?;
        }
        return Err(error);
    }
    Ok(())
}

pub(super) fn activate() -> Result<()> {
    if Path::new(STATE).join("packages").try_exists()? {
        Tool::new("systemctl")
            .args(["start", "luft-system-packages-unlock.service"])
            .status()?;
    }
    Ok(())
}
