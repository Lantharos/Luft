use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Result;

use super::{MOUNTS, defaults, folders, libraries, mounts, selinux};
use crate::local::programs;
use crate::state::NAME;
use crate::state::builds::{self, IMAGE, listed, make_private, retired};
use crate::state::footprint::Footprint;
use crate::state::manifest::Build;
use crate::store::objects;
use luft_command::{all, run};

const EXTENSIONS: &str = "/run/extensions";

fn link_path() -> PathBuf {
    Path::new(EXTENSIONS).join(NAME)
}

/// Where the build that's linked for merging is mounted, if any.
pub fn mounted() -> Option<PathBuf> {
    fs::read_link(link_path()).ok()
}

/// The folder of the build that's linked for merging, if any. It's found by its image's number,
/// so it's the one that's really mounted, whatever its folder was named since.
pub fn linked() -> Option<PathBuf> {
    let mount = mounted()?;
    let number = mount.file_name()?;
    let folders = listed(&builds::builds()).ok()?;
    folders
        .into_iter()
        .chain([retired().join(number)])
        .find(|folder| builds::number(folder).is_ok_and(|found| *number == *found))
}

/// The build that's linked for merging, if any.
pub fn merged() -> Option<Build> {
    linked().and_then(|folder| builds::load(&folder))
}

/// Mounts the build in `folder` beside any other and links it for merging. One that can't be
/// mounted leaves nothing in the folder of mounts, where it would count as used.
pub fn attach(folder: &Path) -> Result<()> {
    make_private(Path::new(MOUNTS))?;
    let target = Path::new(MOUNTS).join(builds::number(folder)?);
    let there = mounts::all()?.iter().any(|mount| mount.target == target);
    if !there {
        fs::create_dir_all(&target)?;
        if let Err(error) = mounts::build(&folder.join(IMAGE), &objects(), &target) {
            fs::remove_dir(&target)?;
            return Err(error);
        }
    }
    link(Some(&target))
}

/// Unmounts every build but the one at `mount`, once the merged system no longer needs them.
pub fn detach_others(mount: Option<&Path>) -> Result<()> {
    mounts::all()?
        .into_iter()
        .map(|there| there.target)
        .filter(|there| there.starts_with(MOUNTS) && Some(there.as_path()) != mount)
        .try_for_each(|there| mounts::detach(&there))
}

pub fn link(mount: Option<&Path>) -> Result<()> {
    let link = link_path();
    match mount {
        Some(mount) => {
            fs::create_dir_all(EXTENSIONS)?;
            let partial = Path::new(MOUNTS).join("link");
            let _ = fs::remove_file(&partial);
            symlink(mount, &partial)?;
            fs::rename(&partial, &link)?;
        }
        None => match fs::remove_file(&link) {
            Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        },
    }
    Ok(())
}

fn merge_again(arguments: &[&str]) -> Result<()> {
    programs::uncover()?;
    let merged = run(Command::new("systemd-sysext").args(arguments)).map(drop);
    all([merged, programs::cover()])
}

pub fn refresh() -> Result<()> {
    merge_again(&["refresh"])
}

/// Merges the packages without having systemd read its units again, which takes as long as the
/// rest and is left for [`reload_units`].
pub fn merge() -> Result<()> {
    merge_again(&["refresh", "--no-reload"])
}

pub fn reload_units() -> Result<()> {
    run(Command::new("systemctl").arg("daemon-reload")).map(drop)
}

/// Brings in what the merged packages need besides their files: users and groups, folders for
/// their state, configuration in /etc, the library cache and SELinux policy.
pub fn settle(build: &Build, footprint: &Footprint, starting: bool) -> Result<()> {
    let declared = &build.declared;
    let mut results = Vec::new();
    if !declared.users.is_empty() || !declared.groups.is_empty() {
        results.push(run(&mut Command::new("systemd-sysusers")).map(drop));
    }
    results.push(folders::keep_private(build, footprint, starting));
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
