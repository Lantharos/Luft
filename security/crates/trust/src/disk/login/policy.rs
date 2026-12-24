use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};

use super::{Account, DIRECTORY, PRIVATE, device, home, layout, startup};
use crate::disk::unlock::{account, keys, luks};
use crate::paths;
use crate::system::secrets::secret::Secret;

const REMINDERS: &str = "/run/luft-recovery-request";
const REQUEST: &str = ".request-recovery";
const INTENT: &str = ".enable-trusted";

fn accounts() -> Result<Vec<Account>> {
    let mut people = Vec::new();
    super::identity::visit(Path::new(PRIVATE), |account| people.push(account))?;
    Ok(people)
}

pub(crate) fn recovery_users() -> Result<Vec<String>> {
    let mut ready = Vec::new();
    for person in accounts()? {
        if person.has_recovery()? {
            ready.push(person.user);
        }
    }
    Ok(ready)
}

pub(super) fn request(owner: &Account, password: &Secret) -> Result<()> {
    ensure!(!owner.trusted_startup, "Already enabled");
    owner.confirm(password)?;
    let _lock = layout::claim()?;
    ensure!(owner.active()?, "Sign in first");
    paths::write_private(&Path::new(PRIVATE).join(REQUEST), b"")?;
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

pub(super) fn dismiss(owner: &Account) -> Result<()> {
    let reminder = Path::new(REMINDERS).join(owner.uid.to_string());
    if reminder.try_exists()? {
        fs::remove_file(reminder)?;
    }
    Ok(())
}

pub(super) fn notify(owner: &Account) -> Result<()> {
    if !owner.trusted_startup
        && !owner.has_recovery()?
        && Path::new(PRIVATE).join(REQUEST).try_exists()?
    {
        let dir = Path::new(REMINDERS);
        if !dir.try_exists()? {
            fs::create_dir(dir)?;
            fs::set_permissions(dir, std::os::unix::fs::PermissionsExt::from_mode(0o711))?;
        }
        paths::write_private(&dir.join(owner.uid.to_string()), b"")?;
    } else {
        dismiss(owner)?;
    }
    Ok(())
}

fn eligible(header: &luks::Header, people: &[Account]) -> Result<()> {
    ensure!(
        header.passphrase_slots().is_empty()
            && header.reencrypting.is_none()
            && header.tokens.iter().all(|(_, token)| {
                token.kind == luks::TPM2
                    || (token.kind == account::TOKEN
                        && people.iter().any(|person| person.id == token.account)
                        && token.keyslots.len() <= 1)
            }),
        "Finish storage changes before enabling trusted startup"
    );
    for person in people {
        ensure!(
            person.has_recovery()?
                && !person.changing().try_exists()?
                && !person.pending(PRIVATE)?
                && header
                    .tokens
                    .iter()
                    .filter(|(_, token)| token.account == person.id
                        && token.device == account::RECOVERY_FACTOR
                        && token.keyslots.len() == 1)
                    .count()
                    == 1,
            "{} needs a verified recovery key",
            person.user
        );
    }
    Ok(())
}

pub(super) fn enable(owner: Account, password: &Secret, phrase: &Secret) -> Result<()> {
    ensure!(!owner.trusted_startup, "Already enabled");
    owner.confirm(password)?;
    let _lock = layout::claim()?;
    let partition = device()?;
    ensure!(owner.active()?, "Sign in first");
    let access = begin(owner, &partition, phrase)?;
    startup::enroll(&partition, &access)?;
    resume(&partition)
}

fn begin(owner: Account, partition: &Path, phrase: &Secret) -> Result<account::Access> {
    let root = Path::new(PRIVATE);
    ensure!(
        !root.join(".provision").try_exists()?,
        "Finish account changes first"
    );
    let people = accounts()?;
    ensure!(people.contains(&owner), "Unknown administrator");
    for person in &people {
        ensure!(
            Account::read(person.uid)? == *person && !person.trusted_startup,
            "Account changed"
        );
        person.verify()?;
        let mount = home::home(&person.id).0;
        ensure!(
            !Path::new(&mount).join(".new-recovery").try_exists()?,
            "Finish account changes first"
        );
    }
    let phrase = keys::recovery_key(phrase)?;
    let access = owner.access(partition, &phrase)?;
    account::verify_recovery(&owner.image(), &phrase)?;
    let header = startup::metadata(partition)?;
    ensure!(
        !header.has(luks::TPM2),
        "Finish trusted startup enrollment first"
    );
    eligible(&header, &people)?;
    paths::write_private(&root.join(INTENT), &serde_json::to_vec(&people)?)?;
    File::open(root)?.sync_all()?;
    Ok(access)
}

pub(super) fn resume(partition: &Path) -> Result<()> {
    let root = Path::new(PRIVATE);
    let intent = root.join(INTENT);
    if !intent.try_exists()? {
        return Ok(());
    }
    let header = startup::metadata(partition)?;
    if !header.has(luks::TPM2) {
        return Ok(());
    }
    startup::validate_tpm(&header)?;
    let people: Vec<Account> = serde_json::from_slice(&fs::read(&intent)?)?;
    eligible(&header, &people)?;
    for original in &people {
        let mut next = original.clone();
        next.trusted_startup = true;
        let current = Account::read(next.uid)?;
        ensure!(
            current == *original || current == next,
            "Account changed during enrollment"
        );
        if next.verify().is_err() {
            original.verify()?;
            paths::write_private(&root.join(&next.id), &next.identity()?)?;
        }
        paths::write_private(
            &Path::new(DIRECTORY).join(next.uid.to_string()),
            &serde_json::to_vec(&next)?,
        )?;
    }
    File::open(root)?.sync_all()?;
    File::open(DIRECTORY)?.sync_all()?;
    for person in &people {
        account::require_tpm(partition, &person.id)?;
    }
    ensure!(
        startup::required(&startup::metadata(partition)?)?,
        "Incomplete trusted startup"
    );
    if root.join(REQUEST).try_exists()? {
        fs::remove_file(root.join(REQUEST))?;
    }
    fs::remove_file(intent)?;
    File::open(root)?.sync_all()?;
    Ok(())
}

#[test]
#[ignore = "Requires the Trusted Startup session VM"]
fn enroll_trusted_accounts() -> Result<()> {
    use crate::system::host::command::Tool;
    ensure!(
        fs::read_to_string("/proc/cmdline")?
            .split_whitespace()
            .any(|arg| arg == "luft.trusted-vm"),
        "Expected session VM"
    );
    let partition = device()?;
    let owner = Account::named("owner")?;
    let phrase =
        Secret::from("legal winner thank year wave sausage worth useful legal winner thank yellow");
    let access = owner.access(&partition, &phrase)?;
    home::with_access(&partition, &access, || {
        let verified = begin(owner, &partition, &phrase)?;
        Tool::new("/usr/libexec/login-trusted")
            .arg(&partition)
            .input(verified.key())
            .status()?;
        resume(&partition)?;
        ensure!(
            Account::named("guest")?.trusted_startup && Account::named("owner")?.trusted_startup,
            "Incomplete enrollment"
        );
        Ok(())
    })
}
