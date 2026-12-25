use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Result;

use super::{defaults, folders, libraries, selinux};
use crate::command::{all, run};
use crate::state::footprint::Footprint;
use crate::state::manifest::Build;
use crate::state::{IMAGE, NAME};

const EXTENSIONS: &str = "/run/extensions";

fn link_path() -> PathBuf {
    Path::new(EXTENSIONS).join(format!("{NAME}.raw"))
}

/// The folder of the build that's linked for merging, if any.
pub fn linked() -> Option<PathBuf> {
    let target = fs::read_link(link_path()).ok()?;
    target.parent().map(Path::to_path_buf)
}

pub fn link(build: Option<&Path>) -> Result<()> {
    let link = link_path();
    match build {
        Some(build) => {
            fs::create_dir_all(EXTENSIONS)?;
            let partial = link.with_extension("new");
            let _ = fs::remove_file(&partial);
            symlink(build.join(IMAGE), &partial)?;
            fs::rename(&partial, &link)?;
        }
        None => match fs::remove_file(&link) {
            Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        },
    }
    Ok(())
}

pub fn refresh() -> Result<()> {
    run(Command::new("systemd-sysext").arg("refresh")).map(drop)
}

/// Merges the packages without having systemd read its units again, which takes as long as the
/// rest and is left for [`reload_units`].
pub fn merge() -> Result<()> {
    run(Command::new("systemd-sysext").args(["refresh", "--no-reload"])).map(drop)
}

pub fn reload_units() -> Result<()> {
    run(Command::new("systemctl").arg("daemon-reload")).map(drop)
}

/// Brings in what the merged packages need besides their files: users and groups, folders for
/// their state, configuration in /etc, the library cache and SELinux policy.
pub fn settle(build: &Build, footprint: &Footprint) -> Result<()> {
    let declared = &build.declared;
    let mut results = Vec::new();
    if !declared.users.is_empty() || !declared.groups.is_empty() {
        results.push(run(&mut Command::new("systemd-sysusers")).map(drop));
    }
    results.push(folders::keep_private(build, footprint));
    results.push(defaults::place(build));
    if build.libraries {
        results.push(libraries::cache());
    }
    if !build.selinux_modules.is_empty() {
        results.push(selinux::load_shipped());
    }
    all(results)
}

/// Has the packages' udev rules apply to the devices that are there already.
pub fn announce_devices(build: &Build) -> Result<()> {
    if !build.udev_rules {
        return Ok(());
    }
    run(Command::new("udevadm").args(["control", "--reload"]))?;
    run(Command::new("udevadm").args(["trigger", "--action=change"])).map(drop)
}

pub fn create_tmpfiles(build: &Build) -> Result<()> {
    let files: Vec<PathBuf> = fs::read_dir("/usr/lib/tmpfiles.d")?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            let name = path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or_default();
            build.tmpfiles.iter().any(|owned| owned == name)
        })
        .collect();
    if files.is_empty() {
        return Ok(());
    }
    run(Command::new("systemd-tmpfiles")
        .arg("--create")
        .args(&files))
    .map(drop)
}

pub fn after_removal(old: Option<&Build>, new: Option<&Build>) -> Result<()> {
    let had = |check: fn(&Build) -> bool| old.is_some_and(check) && !new.is_some_and(check);
    if had(|build| build.libraries) {
        libraries::uncache()?;
    }
    if had(|build| build.udev_rules) {
        run(Command::new("udevadm").args(["control", "--reload"]))?;
    }
    if had(|build| !build.selinux_modules.is_empty()) {
        selinux::load_own()?;
    }
    Ok(())
}
