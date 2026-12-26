use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};

use crate::disk::login::account::{Account, DIRECTORY, PRIVATE};
use crate::disk::login::partition::device;
use crate::disk::login::people::{identity, provision};
use crate::disk::unlock::{
    account::{self, SlotKey},
    keys, luks, startup, volume,
};
use crate::disk::{home, layout};
use crate::paths;
use crate::system::secrets::secret::Secret;

const REMINDERS: &str = "/run/luft-recovery-request";
const REQUEST: &str = ".request-recovery";
const INTENT: &str = ".enable-trusted";

pub(in crate::disk::login) fn accounts() -> Result<Vec<Account>> {
    let mut people = Vec::new();
    identity::visit(Path::new(PRIVATE), |account| people.push(account))?;
    Ok(people)
}

pub(in crate::disk::login) fn has_slot(header: &luks::Header, id: &str) -> bool {
    header
        .tokens
        .iter()
        .filter(|(_, token)| {
            token.kind == account::TOKEN
                && token.account == id
                && token.device == account::RECOVERY_FACTOR
                && token.keyslots.len() == 1
        })
        .count()
        == 1
}

pub(crate) fn recovery_users(header: &luks::Header) -> Result<(Vec<String>, bool)> {
    let people = accounts()?;
    let count = people.len();
    let mut ready = Vec::new();
    for person in people {
        if person.has_recovery()? && has_slot(header, &person.id) && !person.pending(PRIVATE)? {
            ready.push(person.user);
        }
    }
    let complete = count > 0 && count == ready.len();
    Ok((ready, complete))
}

pub(in crate::disk::login) fn request(owner: &Account, password: &Secret) -> Result<()> {
    ensure!(!owner.trusted_startup, "Already enabled");
    owner.confirm(password)?;
    let _lock = layout::wait_claim()?;
    ensure!(owner.active()?, "Sign in first");
    paths::write_private(&Path::new(PRIVATE).join(REQUEST), b"")?;
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

pub(in crate::disk::login) fn dismiss(owner: &Account) -> Result<()> {
    let reminder = Path::new(REMINDERS).join(owner.uid.to_string());
    if reminder.try_exists()? {
        fs::remove_file(reminder)?;
    }
    Ok(())
}

pub(in crate::disk::login) fn notify(owner: &Account) -> Result<()> {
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
                && has_slot(header, &person.id),
            "{} needs a verified recovery key",
            person.user
        );
    }
    Ok(())
}

pub(in crate::disk::login) fn enable(
    owner: Account,
    password: &Secret,
    phrase: &Secret,
) -> Result<()> {
    ensure!(!owner.trusted_startup, "Already enabled");
    owner.confirm(password)?;
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    ensure!(owner.active()?, "Sign in first");
    turn_on(owner, &partition, phrase, startup::enroll)
}

pub(in crate::disk::login) fn begin(
    owner: Account,
    partition: &Path,
    phrase: &Secret,
) -> Result<account::Access> {
    let root = Path::new(PRIVATE);
    provision::settle(partition)?;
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

pub(in crate::disk::login) fn resume(partition: &Path) -> Result<()> {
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
        let record = serde_json::to_vec(&next)?;
        if Account::saved(&next.id)? != next {
            original.verify()?;
            paths::write_private(&root.join(&next.id), &record)?;
        }
        paths::write_private(&Path::new(DIRECTORY).join(next.uid.to_string()), &record)?;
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

pub(super) fn turn_on(
    owner: Account,
    partition: &Path,
    phrase: &Secret,
    enroll: impl FnOnce(&Path, &account::Access) -> Result<()>,
) -> Result<()> {
    let id = owner.id.clone();
    let access = begin(owner, partition, phrase)?;
    enroll(partition, &access)?;
    resume(partition)?;
    volume::remember(&id, &SlotKey::from_secret(access.key().clone())?)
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
    use super::managed;
    use luft_sign_in_wire::{Admission, Secret as Grant};
    let password = Grant::new(b"owner-password".to_vec());
    let phrase = Grant::new(
        b"legal winner thank year wave sausage worth useful legal winner thank yellow".to_vec(),
    );
    ensure!(matches!(
        Account::named("owner")?.admission(None)?,
        Admission::Managed
    ));
    let guest = Grant::new(b"guest-password".to_vec());
    let other_key = Grant::new(
        b"letter advice cage absurd amount doctor acoustic avoid letter advice cage above".to_vec(),
    );
    if !fs::read_to_string("/proc/cmdline")?
        .split_whitespace()
        .any(|arg| arg == "luft.install-owner")
    {
        ensure!(matches!(
            managed::configure("owner", &password, None, None)?,
            Admission::OtherAccounts
        ));
        ensure!(matches!(
            managed::configure("guest", &guest, None, None)?,
            Admission::CreateRecovery
        ));
    }
    ensure!(matches!(
        managed::configure("guest", &guest, None, Some(&other_key))?,
        Admission::Administrator
    ));
    ensure!(matches!(
        managed::configure("owner", &password, None, None)?,
        Admission::StartupUnavailable
    ));
    let result = managed::configure_with(
        "owner",
        &password,
        None,
        Some(&phrase),
        || true,
        |partition, verified| {
            Tool::new("/usr/libexec/login-trusted")
                .arg(partition)
                .input(verified.key())
                .status()?;
            Ok(())
        },
    )?;
    ensure!(matches!(result, Admission::Machine));
    ensure!(
        Account::named("guest")?.trusted_startup && Account::named("owner")?.trusted_startup,
        "Incomplete enrollment"
    );
    Ok(())
}
