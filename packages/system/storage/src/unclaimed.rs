use std::fs::{self, DirBuilder, File};
use std::io::{Error, ErrorKind, Result, Write};
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use rustix::fs::syncfs;

const FOLDER: &str = "luft-unclaimed";
const WAITING: &str = "waiting";
const KEPT: &str = "kept";

/// What the startup image says about an unclaimed computer, for the system it started.
pub const RUNNING: &str = "/run/trustd/unclaimed";

/// The settings whoever installed Luft for someone else chose for them, below `/`. Everything
/// else in `/etc` and `/var` is the image's again at each start of an unclaimed computer.
pub const CHOSEN: &[&str] = &[
    "etc/locale.conf",
    "etc/vconsole.conf",
    "etc/localtime",
    "etc/hostname",
    "etc/X11/xorg.conf.d/00-keyboard.conf",
    "etc/luft/policy.d/90-organization.toml",
    "etc/luft/policy.d/91-organization-private.toml",
    "var/lib/luft-organization/enrollment.toml",
    "var/lib/trustd/enrollment.json",
    "var/lib/trustd/meet.json",
];

/// Whom a computer without an owner waits for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WaitingFor {
    /// Whoever installed Luft for someone else still has something to finish.
    Installer,
    Owner,
}

impl WaitingFor {
    pub fn name(self) -> &'static str {
        match self {
            Self::Installer => "installer",
            Self::Owner => "owner",
        }
    }

    fn read(path: &Path) -> Result<Option<Self>> {
        match fs::read_to_string(path) {
            Ok(name) if name.trim() == Self::Installer.name() => Ok(Some(Self::Installer)),
            Ok(_) => Ok(Some(Self::Owner)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// Whom the running system waits for, when nobody owns it yet.
    pub fn running() -> Option<Self> {
        Self::read(Path::new(RUNNING)).unwrap_or(Some(Self::Owner))
    }
}

/// Copies a file with its owner, permissions and label, in place of what's there.
pub fn copy(from: &Path, to: &Path) -> Result<()> {
    let status = Command::new("cp")
        .args(["--archive", "--remove-destination", "--no-target-directory"])
        .args([from, to])
        .status()?;
    if !status.success() {
        return Err(Error::other(format!(
            "{} couldn't be copied",
            from.display()
        )));
    }
    Ok(())
}

/// The folder at the top of the system partition that makes a computer unclaimed.
pub struct Marker(PathBuf);

impl Marker {
    pub fn at(top: &Path) -> Self {
        Self(top.join(FOLDER))
    }

    pub fn waiting_for(&self) -> Result<Option<WaitingFor>> {
        WaitingFor::read(&self.0.join(WAITING))
    }

    /// Where [`CHOSEN`] is kept.
    pub fn chosen(&self) -> PathBuf {
        self.0.join(KEPT)
    }

    /// Keeps what's chosen in the system at `root` for every start until someone owns it.
    pub fn keep_chosen(&self, root: &Path) -> Result<()> {
        self.forget_chosen()?;
        for name in CHOSEN {
            let from = root.join(name);
            if from.symlink_metadata().is_err() {
                continue;
            }
            let to = self.chosen().join(name);
            DirBuilder::new()
                .recursive(true)
                .mode(0o700)
                .create(to.parent().expect("settings are in folders"))?;
            copy(&from, &to)?;
        }
        Ok(())
    }

    pub fn forget_chosen(&self) -> Result<()> {
        match fs::remove_dir_all(self.chosen()) {
            Err(error) if error.kind() != ErrorKind::NotFound => Err(error),
            _ => Ok(()),
        }
    }

    /// Has the next starts wait for `who`, once everything kept for them is on the drive.
    pub fn wait_for(&self, who: WaitingFor) -> Result<()> {
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&self.0)?;
        let next = self.0.join(".next");
        let mut file = File::create(&next)?;
        file.write_all(who.name().as_bytes())?;
        syncfs(&file)?;
        fs::rename(next, self.0.join(WAITING))?;
        File::open(&self.0)?.sync_all()
    }

    pub fn remove(&self) -> Result<()> {
        fs::remove_file(self.0.join(WAITING))?;
        File::open(&self.0)?.sync_all()?;
        fs::remove_dir_all(&self.0)
    }
}
