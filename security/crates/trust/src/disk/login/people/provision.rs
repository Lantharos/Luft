use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};

use super::registration;
use crate::disk::login::account::{Account, DIRECTORY, PRIVATE, local};
use crate::disk::login::credentials::activation;
use crate::disk::login::partition::{MARKER, device};
use crate::disk::unlock::{account, keys, luks, startup};
use crate::disk::{encryption, home, layout, unclaimed};
use crate::paths;
use crate::system::host::{blocks, command::Tool, uuid};
use crate::system::secrets::secret::Secret;

pub fn initialize_machine(partition: &Path, recovery: &Secret) -> Result<()> {
    let _lock = layout::wait_claim()?;
    initialize(partition, |state| {
        let key = keys::recovery_key(recovery)?;
        encryption::initialize(state, &key)?;
        account::recover(state, home::MACHINE, &key)
    })
}

fn initialize(partition: &Path, open: impl FnOnce(&Path) -> Result<()>) -> Result<()> {
    let state = device()?;
    ensure!(
        partition.canonicalize()? == state.canonicalize()? && !Path::new(MARKER).try_exists()?,
        "Expected a new machine partition next to Luft"
    );
    let name = blocks::kernel_name(&state).context("Missing machine partition")?;
    ensure!(
        blocks::holders(&name).is_empty()
            && Tool::new("wipefs")
                .args(["--noheadings", "--output", "TYPE"])
                .arg(&state)
                .output()?
                .trim()
                .is_empty(),
        "Machine partition already in use"
    );
    open(&state)?;
    let features: &[&str] = if blocks::is_rotational(&name) {
        &[]
    } else {
        &["--features", "^no-holes"]
    };
    let formatted = Tool::new("mkfs.btrfs")
        .arg("--nodiscard")
        .args(features)
        .arg(Path::new("/dev/mapper").join(home::MACHINE))
        .status();
    Tool::new("cryptsetup")
        .args(["close", home::MACHINE])
        .status()?;
    formatted?;
    registration::mark_system()
}

#[derive(Serialize, Deserialize)]
struct Plan {
    owner: Account,
    machine: String,
    slot: u32,
    import: bool,
}

const ADDING: &str = "/run/trustd/machine/accounts/.adding";

/// Someone whose account is being made, but whose home isn't planned yet.
pub(in crate::disk::login) fn adding() -> Result<Option<String>> {
    if !Path::new(ADDING).try_exists()? {
        return Ok(None);
    }
    Ok(Some(fs::read_to_string(ADDING)?))
}

pub(in crate::disk::login) fn add(user: &str) -> Result<()> {
    paths::write_private(Path::new(ADDING), user.as_bytes())?;
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

pub(in crate::disk::login) fn added() -> Result<()> {
    if Path::new(ADDING).try_exists()? {
        fs::remove_file(ADDING)?;
        File::open(PRIVATE)?.sync_all()?;
    }
    Ok(())
}

pub(in crate::disk::login) fn forget(user: &str) -> Result<()> {
    if let Ok((uid, _)) = local(user)
        && !Path::new(DIRECTORY).join(uid.to_string()).try_exists()?
    {
        Tool::new("userdel").args(["--", user]).status()?;
    }
    added()
}

pub(in crate::disk::login) fn pending_owner() -> Result<Option<Account>> {
    let intent = Path::new(PRIVATE).join(".provision");
    if !intent.try_exists()? {
        return Ok(None);
    }
    let plan: Plan = serde_json::from_slice(&fs::read(intent)?)?;
    Ok(Some(plan.owner))
}

/// Forgets the plan of an account that was finished just before the computer went off.
pub(in crate::disk::login) fn settle(partition: &Path) -> Result<()> {
    let intent = Path::new(PRIVATE).join(".provision");
    if !intent.try_exists()? {
        return Ok(());
    }
    let plan: Plan = serde_json::from_slice(&fs::read(&intent)?)?;
    let uid = plan.owner.uid;
    if plan.import
        || !Path::new(DIRECTORY).join(uid.to_string()).try_exists()?
        || startup::metadata(partition)?.has(luks::RECOVERY)
    {
        return Ok(());
    }
    ensure!(Account::read(uid)? == plan.owner, "Account changed");
    plan.owner.verify()?;
    fs::remove_file(intent)?;
    File::open(PRIVATE)?.sync_all()?;
    Ok(())
}

pub(in crate::disk::login) fn discard_unpublished(
    partition: &Path,
    access: &account::Access,
) -> Result<()> {
    let _lock = layout::wait_claim()?;
    home::with_access(partition, access, || {
        settle(partition)?;
        let intent = Path::new(PRIVATE).join(".provision");
        if !intent.try_exists()? {
            return adding()?.map_or(Ok(()), |user| forget(&user));
        }
        let plan: Plan = serde_json::from_slice(&fs::read(&intent)?)?;
        let published = Path::new(DIRECTORY)
            .join(plan.owner.uid.to_string())
            .try_exists()?;
        if plan.import || published {
            return Ok(());
        }
        let id = &plan.owner.id;
        ensure!(uuid::is_uuid(id), "Invalid pending account identifier");
        home::lock_home(id)?;
        let partial = Path::new(home::STATE)
            .join("homes")
            .join(format!("{id}.partial"));
        if partial.try_exists()? {
            fs::remove_file(partial)?;
        }
        if plan.owner.image().try_exists()? {
            fs::remove_file(plan.owner.image())?;
        }
        account::retire(partition, id)?;
        plan.owner.clear_ready()?;
        if plan.owner.verifier().try_exists()? {
            fs::remove_file(plan.owner.verifier())?;
        }
        let identity = Path::new(PRIVATE).join(id);
        if identity.try_exists()? {
            fs::remove_file(identity)?;
        }
        fs::remove_file(intent)?;
        File::open(PRIVATE)?.sync_all()?;
        forget(&plan.owner.user)
    })
}

impl Plan {
    fn finish(
        &self,
        partition: &Path,
        access: &account::Access,
        recovery: Option<&Secret>,
        password: &account::DiskKeys,
    ) -> Result<()> {
        let images = Path::new(home::STATE).join("homes");
        registration::directory(&images)?;
        let owner = &self.owner;
        let id = &owner.id;
        let partial = images.join(format!("{id}.partial"));
        if partial.try_exists()? {
            fs::remove_file(partial)?;
        }
        if !owner.image().try_exists()? {
            home::create_locked(&images, id, recovery, &password.home)?;
        }
        account::verify_registration(&owner.image(), id, &password.home, recovery)?;
        if owner.trusted_startup {
            let keys = activation::personal(owner, recovery.context("Recovery required")?)?;
            access.provision(
                partition,
                id,
                self.slot,
                account::RECOVERY_FACTOR,
                &keys.machine,
            )?;
        } else {
            access.provision(partition, id, self.slot, "", &password.machine)?;
        }
        home::with_home(
            partition,
            id,
            home::Credential {
                factor: "",
                keys: password,
            },
            owner.trusted_startup,
            None,
            None,
            |_| registration::register_locked(&owner.user, id, self.import, recovery, password),
        )?;
        home::lock_home(id)
    }
}

pub(in crate::disk::login) enum Sponsor<'a> {
    New(&'a Path),
    Existing(&'a account::Access),
    Recovery(&'a str, &'a Secret),
    Initial(Option<&'a Secret>),
}

pub fn provision(
    user: &str,
    authorization: Option<(&str, &Secret)>,
    previous: Option<&Secret>,
    recovery: &Secret,
    password: Option<&Secret>,
    initialize: Option<&Path>,
) -> Result<String> {
    let sponsor = match (initialize, authorization) {
        (Some(path), None) => Sponsor::New(path),
        (Some(_), Some(_)) => anyhow::bail!("Unexpected authorization"),
        (_, Some((name, key))) => Sponsor::Recovery(name, key),
        (_, None) => Sponsor::Initial(previous),
    };
    enroll(user, sponsor, recovery, password)
}

pub(in crate::disk::login) fn enroll(
    user: &str,
    sponsor: Sponsor<'_>,
    recovery: &Secret,
    password: Option<&Secret>,
) -> Result<String> {
    let _lock = layout::wait_claim()?;
    let import = password.is_none();
    if let Some(password) = password {
        account::check_password(password)?;
    } else {
        ensure!(
            crate::disk::in_initrd()?,
            "Import accounts during offline conversion"
        );
    }
    let phrase = (!recovery.is_empty())
        .then(|| keys::recovery_key(recovery))
        .transpose()?;
    let recovery = phrase.as_ref();
    ensure!(
        recovery.is_some() || !luft_policy::Policy::load().encryption.needs_recovery(),
        luft_policy::MANAGED
    );
    ensure!(
        !import || recovery.is_some(),
        "Import requires a personal recovery key"
    );
    let (uid, gid) = local(user)?;
    let partition = device()?;
    ensure!(
        !Path::new(&format!("/run/user/{uid}")).try_exists()?
            && blocks::mount_at(&format!("/var/home/{user}")).is_none(),
        "Sign out first"
    );
    if matches!(sponsor, Sponsor::New(_)) {
        unclaimed::start_over(&partition)?;
    }
    let published = Path::new(DIRECTORY).join(uid.to_string()).try_exists()?;
    let first = if let Sponsor::New(path) = sponsor {
        ensure!(!published, "Account already registered");
        let id = uuid::random()?;
        let keys = account::DiskKeys::password(&id, password.context("Missing password")?)?;
        initialize(path, |path| {
            account::initialize(path, &id, &keys.machine)?;
            account::unlock(path, &id, home::MACHINE, "", &keys.machine)
        })?;
        Some((id, keys))
    } else {
        None
    };
    let metadata = startup::metadata(&partition)?;
    ensure!(
        !metadata.has(luks::TPM2) || recovery.is_some(),
        "Trusted startup requires recovery"
    );
    let temporary = metadata.slots_of(luks::RECOVERY);
    ensure!(temporary.len() <= 1, "Unexpected startup recovery slots");
    let owned;
    let access = match sponsor {
        Sponsor::New(_) => {
            let (id, keys) = first.as_ref().context("Missing initial account")?;
            owned = account::Access::password(&partition, id, &keys.machine)?
                .context("Invalid initial key")?;
            &owned
        }
        Sponsor::Existing(access) => {
            ensure!(temporary.is_empty(), "Finish setup first");
            access
        }
        Sponsor::Recovery(name, key) => {
            ensure!(
                temporary.is_empty() && Some(&keys::recovery_key(key)?) != recovery,
                "Each person needs their own recovery key"
            );
            owned = Account::named(name)?.access(&partition, key)?;
            &owned
        }
        Sponsor::Initial(previous) => {
            let personal = recovery.context("Missing personal recovery key")?;
            owned = if temporary.is_empty() {
                ensure!(published, "Authorize this account first");
                Account::named(user)?.access(&partition, personal)?
            } else {
                let initial = previous.unwrap_or(personal);
                ensure!(
                    !import || keys::recovery_key(initial)? != *personal,
                    "Choose a new personal recovery key"
                );
                account::Access::initial(&partition, initial)?
            };
            &owned
        }
    };
    home::with_access(&partition, access, || {
        let trusted_startup = metadata.has(luks::TPM2);
        registration::directory(Path::new(PRIVATE))?;
        let intent = Path::new(PRIVATE).join(".provision");
        let plan = if intent.try_exists()? {
            let plan: Plan = serde_json::from_slice(&fs::read(&intent)?)?;
            ensure!(
                plan.owner.user == user
                    && plan.owner.uid == uid
                    && plan.owner.gid == gid
                    && uuid::is_uuid(&plan.owner.id)
                    && plan.owner.trusted_startup == trusted_startup
                    && plan.machine == metadata.uuid
                    && plan.import == import,
                "Finish the previous account first"
            );
            plan
        } else {
            ensure!(!published, "Account already registered");
            startup::required(&metadata)?;
            ensure!(
                metadata.passphrase_slots().is_empty(),
                "Retire the previous startup passphrase before adding accounts"
            );
            ensure!(
                metadata.keyslots.len() <= 29,
                "Insufficient machine keyslots"
            );
            let owner = Account {
                trusted_startup,
                user: user.to_string(),
                uid,
                gid,
                id: match &first {
                    Some((id, _)) => id.clone(),
                    None => uuid::random()?,
                },
            };
            let previous = Path::new(home::STATE)
                .join("state/os/default/var/home")
                .join(user);
            if import {
                owner.check_owner(&previous)?;
            } else {
                ensure!(!previous.try_exists()?, "Existing home requires import");
            }
            let plan = Plan {
                owner,
                slot: if first.is_some() {
                    0
                } else {
                    metadata.free_slot()?
                },
                machine: metadata.uuid.clone(),
                import,
            };
            paths::write_private(&intent, &serde_json::to_vec(&plan)?)?;
            File::open(PRIVATE)?.sync_all()?;
            added()?;
            plan
        };
        if !published {
            plan.owner.provision_password(password)?;
        }
        let password = if let Some((_, keys)) = first {
            keys
        } else if let Some(password) = password {
            account::DiskKeys::password(&plan.owner.id, password)?
        } else {
            plan.owner.queue()?;
            let id = &plan.owner.id;
            account::DiskKeys::from_seed(
                id,
                &account::DiskKeys::recovery_seed(id, recovery.context("Missing recovery key")?),
                "import",
            )?
        };
        if published {
            ensure!(Account::read(uid)? == plan.owner, "Account changed");
            plan.owner.verify()?;
            account::verify_registration(
                &plan.owner.image(),
                &plan.owner.id,
                &password.home,
                recovery,
            )?;
            if !trusted_startup {
                account::verify_password(&partition, &plan.owner.id, &password.machine)?;
            }
            home::lock_home(&plan.owner.id)?;
        } else {
            plan.finish(&partition, access, recovery, &password)?;
        }
        plan.owner
            .finish_recovery(&partition, &metadata, recovery)?;
        fs::remove_file(intent)?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(plan.owner.id)
    })
}

pub fn require_trusted_startup(
    partition: &Path,
    user: Option<&str>,
    recovery: &Secret,
) -> Result<()> {
    let _lock = layout::wait_claim()?;
    ensure!(
        partition.canonicalize()? == device()?.canonicalize()?,
        "Unexpected machine partition"
    );
    let access = if let Some(user) = user {
        let owner = Account::named(user)?;
        ensure!(
            owner.trusted_startup,
            "This computer does not require trusted startup"
        );
        owner.access(partition, recovery)?
    } else {
        account::Access::initial(partition, recovery)?
    };
    startup::require(partition, &access)
}
