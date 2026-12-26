use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use luft_i18n::t;

use crate::L10N;
use crate::system::command::Tool;

const DEPLOYMENTS: &str = "state/deploy";
const SHARED_VAR: &str = "state/os/default/var";
const REPOSITORY: &str = "composefs";
const RUNNING: &str = "composefs.digest=";
const CONTEXTS: &str = "etc/selinux/targeted/contexts/files/file_contexts";

pub struct Deployment {
    pub root: PathBuf,
    mounted: bool,
    pub(super) machine_open: bool,
    pub(super) private_home: Option<String>,
}

pub(super) fn bind(source: &Path, target: &Path) -> Result<()> {
    Tool::new("mount")
        .args(["--bind", "--make-private"])
        .arg(source)
        .arg(target)
        .run()
}

fn relabel_in(root: &Path, contexts: &Path, flags: &[&str], paths: &[PathBuf]) -> Result<()> {
    if paths.is_empty() || !contexts.exists() {
        return Ok(());
    }
    let mut setfiles = Tool::new("setfiles").args(flags);
    if root != Path::new("/") {
        setfiles = setfiles.arg("-r").arg(root);
    }
    setfiles.arg(contexts).args(paths).run()
}

impl Deployment {
    pub fn running() -> Self {
        Self {
            root: PathBuf::from("/"),
            machine_open: false,
            private_home: None,
            mounted: false,
        }
    }

    fn image(target: &Path, state: &Path, at: &Path) -> Result<Self> {
        let id = state
            .file_name()
            .with_context(|| t!(L10N, "installer-deployment-unnamed"))?;
        std::fs::create_dir_all(at)?;
        Tool::new("bootc")
            .args(["internals", "cfs", "--repo"])
            .arg(target.join(REPOSITORY))
            .args(["mount", "--fuse=no"])
            .arg(id)
            .arg(at)
            .run()
            .with_context(|| t!(L10N, "installer-deployment-unopened"))?;
        Ok(Self {
            root: at.to_owned(),
            machine_open: false,
            private_home: None,
            mounted: true,
        })
    }

    pub fn mount(target: &Path, at: &Path) -> Result<Self> {
        Self::mount_where(target, at, |_| true)
    }

    /// The running system the way it's on the drive, below what this start keeps in memory.
    pub fn mount_running(target: &Path, at: &Path) -> Result<Self> {
        let command_line = std::fs::read_to_string("/proc/cmdline")?;
        let running = command_line
            .split_whitespace()
            .find_map(|argument| argument.strip_prefix(RUNNING)?.split_once(':'))
            .map(|(_, digest)| digest)
            .with_context(|| t!(L10N, "installer-no-deployment"))?;
        Self::mount_where(target, at, |name| name == running)
    }

    fn mount_where(target: &Path, at: &Path, wanted: impl Fn(&str) -> bool) -> Result<Self> {
        let state = std::fs::read_dir(target.join(DEPLOYMENTS))
            .with_context(|| t!(L10N, "installer-no-deployment"))?
            .flatten()
            .find(|entry| entry.path().is_dir() && entry.file_name().to_str().is_some_and(&wanted))
            .with_context(|| t!(L10N, "installer-no-deployment"))?
            .path();
        let deployment = Self::image(target, &state, at)?;
        bind(&state.join("etc"), &at.join("etc"))?;
        bind(&target.join(SHARED_VAR), &at.join("var"))?;
        Ok(deployment)
    }

    pub fn etc(&self, path: &str) -> PathBuf {
        self.root.join("etc").join(path)
    }

    pub fn var(&self, path: &str) -> PathBuf {
        self.root.join("var").join(path)
    }

    pub fn relabel(&self, paths: &[PathBuf]) -> Result<()> {
        self.set_contexts(&["-F"], paths)
    }

    pub fn relabel_kept(&self, paths: &[PathBuf]) -> Result<()> {
        self.set_contexts(&[], paths)
    }

    fn contexts(&self) -> PathBuf {
        self.root.join(CONTEXTS)
    }

    fn set_contexts(&self, flags: &[&str], paths: &[PathBuf]) -> Result<()> {
        relabel_in(&self.root, &self.contexts(), flags, paths)
    }
}

impl Deployment {
    pub fn finish(mut self) -> Result<()> {
        self.unmount()
    }

    fn unmount(&mut self) -> Result<()> {
        let mut first = Ok(());
        if let Some(uid) = self.private_home.take()
            && self.mounted
            && let Err(error) = Tool::new("chroot")
                .arg(&self.root)
                .args(["trustctl", "encryption", "logout", &uid])
                .run()
        {
            first = Err(error);
        }
        if self.mounted {
            match Tool::new("umount").arg("--recursive").arg(&self.root).run() {
                Ok(()) => self.mounted = false,
                Err(error) => {
                    if first.is_ok() {
                        first = Err(error);
                    }
                }
            }
        }
        if self.machine_open {
            if !Path::new("/dev/mapper/luft-machine").exists() {
                self.machine_open = false;
            } else {
                match Tool::new("cryptsetup")
                    .args(["close", "luft-machine"])
                    .run()
                {
                    Ok(()) => self.machine_open = false,
                    Err(error) => {
                        if first.is_ok() {
                            first = Err(error);
                        }
                    }
                }
            }
        }
        first
    }
}

impl Drop for Deployment {
    fn drop(&mut self) {
        if let Err(error) = self.unmount() {
            eprintln!("The new system's deployment couldn't be unmounted: {error:#}");
        }
    }
}

#[cfg(test)]
#[test]
#[ignore = "Runs inside os/vm/homes/session with INSTALLER=1"]
fn install_encrypted_owner() -> Result<()> {
    use super::account::Account;
    use zeroize::Zeroizing;

    let boot = std::fs::read_to_string("/proc/cmdline")?;
    anyhow::ensure!(
        ["luft.login-vm", "luft.install-owner", "install"]
            .iter()
            .all(|flag| boot.split_whitespace().any(|arg| arg == *flag))
    );
    if !boot.split_whitespace().any(|arg| arg == "luft.trusted-vm") {
        use luft_organization::{Computer, Enrollment, Key, Release};
        let key = Key::generate();
        for (name, rules) in [
            ("startup", "trusted-startup-required = true"),
            ("recovery", "recovery-key-required = true"),
        ] {
            let policy = format!("[organization]\nname = \"School\"\n[encryption]\n{rules}\n");
            let signed = Enrollment::sign(&key, "https://school.example/policy", 1, &policy);
            std::fs::write(format!("/run/{name}.toml"), signed)?;
        }
        let release = Release {
            computer: Computer::Every,
            serial: 2,
        };
        std::fs::write("/run/release.toml", release.sign(&key))?;
    }
    let target = PathBuf::from("/run/installer-target");
    std::fs::create_dir(&target)?;
    bind(Path::new("/"), &target)?;
    let mut system = Deployment {
        root: target,
        mounted: true,
        machine_open: false,
        private_home: None,
    };
    let account = Account {
        name: "owner".into(),
        full_name: "Owner".into(),
        password: Zeroizing::new("owner-password".into()),
        recovery_key: if boot.split_whitespace().any(|arg| arg == "luft.trusted-vm") {
            Zeroizing::new(
                "legal winner thank year wave sausage worth useful legal winner thank yellow"
                    .into(),
            )
        } else {
            Zeroizing::default()
        },
    };
    system.create_private(Path::new("/sysroot"), "/dev/vda3", &account)?;
    let home = system.var("home/owner");
    anyhow::ensure!(home.join(".bashrc").is_file());
    system.finish()?;
    anyhow::ensure!(
        std::fs::read_dir("/var/home/owner")?.next().is_none()
            && !Path::new("/dev/mapper/luft-machine").exists()
    );
    Ok(())
}
