use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};

use super::{keys, luks};
use crate::disk::layout;
use crate::system::host::command::Tool;
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

pub const TOKEN: &str = "luft-account";

fn header(device: &Path, account: &str) -> Result<luks::Header> {
    ensure!(uuid::is_uuid(account), "Invalid account identifier");
    let header = luks::read(device, None, 0)?.context("Expected a LUKS2 volume")?;
    ensure!(
        header.reencrypting.is_none(),
        "Volume key change in progress"
    );
    Ok(header)
}

struct Enrollment {
    token: u32,
    slots: Vec<u32>,
}

impl Enrollment {
    fn read(header: &luks::Header, account: &str) -> Result<Self> {
        let mut tokens = header
            .tokens
            .iter()
            .filter(|(_, token)| token.kind == TOKEN && token.account == account);
        let (number, token) = tokens.next().context("Account is not enrolled")?;
        ensure!(
            tokens.next().is_none() && matches!(token.keyslots.len(), 1 | 2),
            "Ambiguous account enrollment"
        );
        let slots = token
            .keyslots
            .iter()
            .map(|key| key.parse())
            .collect::<Result<Vec<u32>, _>>()?;
        for slot in &slots {
            let owners = header
                .tokens
                .iter()
                .flat_map(|(_, token)| &token.keyslots)
                .filter(|key| key.parse::<u32>().ok() == Some(*slot))
                .count();
            ensure!(
                header.keyslots.contains(slot) && owners == 1,
                "Invalid account slot"
            );
        }
        Ok(Self {
            token: *number,
            slots,
        })
    }

    fn matching(&self, device: &Path, password: &Secret) -> Result<u32> {
        self.slots
            .iter()
            .copied()
            .find(|slot| keys::opens_slot(device, *slot, password))
            .context("Password does not unlock this account")
    }
}

fn slot(header: &luks::Header, account: &str) -> Result<u32> {
    let enrollment = Enrollment::read(header, account)?;
    ensure!(
        enrollment.slots.len() == 1,
        "Finish changing the account password first"
    );
    Ok(enrollment.slots[0])
}

fn set_slots(device: &Path, account: &str, slots: &[u32], replace: Option<u32>) -> Result<()> {
    let token = Secret::from(
        serde_json::json!({
            "type": TOKEN,
            "keyslots": slots.iter().map(u32::to_string).collect::<Vec<_>>(),
            "luft-account": account
        })
        .to_string(),
    );
    let mut import = Tool::new("cryptsetup").args(["token", "import", "--json-file", "-"]);
    if let Some(number) = replace {
        import = import
            .args(["--token-replace", "--token-id"])
            .arg(number.to_string());
    }
    import.arg(device).input(&token).status()
}

fn checked_recovery(device: &Path, header: &luks::Header, typed: &Secret) -> Result<Secret> {
    let recovery = keys::recovery_key(typed)?;
    ensure!(
        header
            .slots_of(luks::RECOVERY)
            .into_iter()
            .any(|id| keys::opens_slot(device, id, &recovery)),
        "Recovery key refused"
    );
    Ok(recovery)
}

fn check_password(password: &Secret) -> Result<()> {
    ensure!(
        password.text().chars().count() >= keys::SHORTEST_PASSPHRASE
            && !keys::is_recovery_key(password),
        "Choose a different account password"
    );
    Ok(())
}

pub fn verify_registration(
    device: &Path,
    account: &str,
    password: &Secret,
    recovery: &Secret,
) -> Result<String> {
    let header = header(device, account)?;
    let keyslot = slot(&header, account)?;
    ensure!(
        keys::opens_slot(device, keyslot, password),
        "Password does not open the registered account slot"
    );
    checked_recovery(device, &header, recovery)?;
    Ok(header.uuid)
}

pub fn enroll(device: &Path, account: &str, typed: &Secret, password: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let before = header(device, account)?;
    ensure!(
        !before
            .tokens
            .iter()
            .any(|(_, token)| token.kind == TOKEN && token.account == account),
        "Account already enrolled"
    );
    check_password(password)?;
    let recovery = checked_recovery(device, &before, typed)?;
    let id = keys::add_keyslot(device, &recovery, password, &before)?;
    let added = set_slots(device, account, &[id], None);
    if let Err(error) = added {
        keys::remove_slot(device, &before, id)?;
        return Err(error);
    }
    let after = header(device, account)?;
    ensure!(
        slot(&after, account)? == id && keys::opens_slot(device, id, password),
        "Could not verify enrollment"
    );
    Ok(())
}

pub fn open(device: &Path, account: &str, mapping: &str, password: &Secret) -> Result<()> {
    let enrollment = Enrollment::read(&header(device, account)?, account)?;
    let id = match enrollment.slots.as_slice() {
        [single] => *single,
        _ => enrollment.matching(device, password)?,
    };
    Tool::new("cryptsetup")
        .args(["open", "--type", "luks2", "--key-file", "-", "--key-slot"])
        .arg(id.to_string())
        .arg("--")
        .arg(device)
        .arg(mapping)
        .input(password)
        .status()
}

pub fn revoke(device: &Path, account: &str, typed: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let header = header(device, account)?;
    let id = slot(&header, account)?;
    checked_recovery(device, &header, typed)?;
    keys::remove_slot(device, &header, id)
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct Reservation {
    volume: String,
    token: u32,
    old: u32,
    spare: u32,
}

impl Reservation {
    pub fn plan(device: &Path, account: &str) -> Result<Self> {
        let before = header(device, account)?;
        let enrollment = Enrollment::read(&before, account)?;
        let [old] = enrollment.slots.as_slice() else {
            anyhow::bail!("A password change is unfinished");
        };
        Ok(Self {
            spare: before.free_slot()?,
            old: *old,
            token: enrollment.token,
            volume: before.uuid,
        })
    }

    fn check(&self, metadata: &luks::Header, account: &str) -> Result<Enrollment> {
        let enrollment = Enrollment::read(metadata, account)?;
        ensure!(
            metadata.uuid == self.volume
                && enrollment.token == self.token
                && enrollment
                    .slots
                    .iter()
                    .all(|id| *id == self.old || *id == self.spare),
            "Storage changed during password update"
        );
        Ok(enrollment)
    }

    pub fn reconcile(&self, device: &Path, account: &str, authenticated: &Secret) -> Result<()> {
        let metadata = header(device, account)?;
        let enrollment = self.check(&metadata, account)?;
        let keep = enrollment.matching(device, authenticated)?;
        let discard = if self.old == keep {
            self.spare
        } else {
            self.old
        };
        if metadata.keyslots.contains(&discard) {
            ensure!(
                enrollment.slots.contains(&discard)
                    || (discard == self.spare && metadata.passphrase_slots().contains(&discard)),
                "Another token owns the reserved slot"
            );
            keys::kill_slot(device, discard)?;
        }
        Ok(())
    }

    pub fn stage(
        &self,
        device: &Path,
        account: &str,
        current: &Secret,
        new: &Secret,
    ) -> Result<Change> {
        check_password(new)?;
        ensure!(new != current, "Choose a different password");
        let before = header(device, account)?;
        let enrollment = self.check(&before, account)?;
        ensure!(
            before.free_slot()? == self.spare,
            "Reserved slot unavailable"
        );
        let old = enrollment.matching(device, current)?;
        let added = keys::add_keyslot(device, current, new, &before)?;
        let verify = || -> Result<()> {
            ensure!(
                keys::opens_slot(device, added, new),
                "Could not verify new password"
            );
            set_slots(device, account, &[old, added], Some(enrollment.token))?;
            let updated = Enrollment::read(&header(device, account)?, account)?;
            ensure!(
                updated.slots.contains(&added) && updated.slots.contains(&old),
                "Could not stage new password"
            );
            Ok(())
        };
        if let Err(error) = verify() {
            keys::kill_slot(device, added)?;
            return Err(error);
        }
        Ok(Change {
            device: device.to_owned(),
            account: account.to_owned(),
            old,
            new: added,
        })
    }
}

pub struct Change {
    device: PathBuf,
    account: String,
    old: u32,
    new: u32,
}

impl Change {
    pub fn finish(self, changed: bool) -> Result<()> {
        let (keep, discard) = if changed {
            (self.new, self.old)
        } else {
            (self.old, self.new)
        };
        keys::kill_slot(&self.device, discard)?;
        ensure!(
            slot(&header(&self.device, &self.account)?, &self.account)? == keep,
            "Unexpected account slot after password change"
        );
        Ok(())
    }
}
