use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_i18n::t;
use luft_installer_contract::Encryption;
use zeroize::Zeroizing;

use super::account::{Account, ids};
use super::deployment::{Deployment, bind};
use crate::L10N;
use crate::system::command::Tool;

impl Deployment {
    fn storage(&self, action: &str, target: &str, input: String) -> Tool {
        Tool::new("chroot")
            .arg(&self.root)
            .args(["trustctl", "encryption", action, target])
            .input(Zeroizing::new(input).as_bytes())
    }

    pub fn create_private(
        &mut self,
        system: &Path,
        state: &str,
        account: &Account,
        encryption: &Encryption,
    ) -> Result<()> {
        let size = Tool::new("blockdev")
            .args(["--getsize64", state])
            .output()?
            .trim()
            .parse::<u64>()?;
        let size_mib = (size >> 20)
            .checked_sub(4096)
            .with_context(|| t!(L10N, "installer-data-space"))?;
        let phrase = encryption.recovery_key.as_str();
        ensure!(
            !phrase.contains(['\n', '\r']),
            t!(L10N, "installer-recovery-key-invalid")
        );
        fs::create_dir_all(self.var("home"))?;
        fs::create_dir_all(self.var("lib"))?;
        account.register(self)?;
        bind(system, &self.root.join("sysroot"))?;
        for folder in ["dev", "sys", "proc"] {
            bind(&Path::new("/").join(folder), &self.root.join(folder))?;
        }
        Tool::new("mount")
            .args(["-t", "tmpfs", "-o", "mode=0755,nosuid,nodev", "tmpfs"])
            .arg(self.root.join("run"))
            .run()?;
        for folder in ["run/cryptsetup", "run/trustd"] {
            fs::create_dir_all(self.root.join(folder))?;
        }
        self.machine_open = true;
        self.storage("initialize-machine", state, format!("{phrase}\n"))
            .run()?;
        let password = account.password.as_str();
        self.storage(
            "provision-home",
            &account.name,
            format!("{phrase}\n{password}\n"),
        )
        .arg("--size-mib")
        .arg(size_mib.to_string())
        .run()?;
        self.relabel(&[
            self.root.join("sysroot/luft-accounts"),
            self.var("lib/luft-accounts"),
        ])?;
        let ids = ids(&self.etc(""), &account.name)?;
        let (uid, _) = ids
            .split_once(':')
            .with_context(|| t!(L10N, "installer-account-not-saved"))?;
        self.storage("login", &account.name, format!("{password}\n"))
            .run()?;
        self.private_home = Some(uid.to_owned());
        account.populate(self, false)
    }
}
