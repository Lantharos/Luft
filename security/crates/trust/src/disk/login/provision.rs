use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};

use super::{Account, DIRECTORY, PRIVATE, device, home, layout, local, registration, startup};
use crate::disk::encryption;
use crate::disk::unlock::{account, keys, luks};
use crate::paths;
use crate::system::host::{blocks, command::Tool, uuid};
use crate::system::secrets::secret::Secret;

pub fn initialize_machine(partition: &Path, recovery: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let state = device()?;
    ensure!(
        partition.canonicalize()? == state.canonicalize()?
            && !Path::new(super::MARKER).try_exists()?,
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
    let key = keys::recovery_key(recovery)?;
    encryption::initialize(&state, &key)?;
    account::recover(&state, home::MACHINE, &key)?;
    let formatted = Tool::new("mkfs.btrfs")
        .arg("--nodiscard")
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
    slot: Option<u32>,
    size_mib: u64,
    import: bool,
}

impl Plan {
    fn finish(
        &self,
        partition: &Path,
        machine: &Secret,
        recovery: &Secret,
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
            home::create_locked(&images, id, self.size_mib, recovery, &password.home)?;
        }
        account::verify_registration(&owner.image(), id, &password.home, recovery)?;
        if let Some(slot) = self.slot {
            account::provision(partition, id, slot, machine, &password.machine)?;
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
            |_| {
                registration::register_locked(
                    &owner.user,
                    id,
                    self.import,
                    machine,
                    recovery,
                    password,
                )
            },
        )?;
        home::lock_home(id)
    }
}

pub fn provision(
    user: &str,
    size_mib: u64,
    machine: &Secret,
    recovery: &Secret,
    password: Option<&Secret>,
) -> Result<String> {
    let _lock = layout::claim()?;
    let import = password.is_none();
    if let Some(password) = password {
        account::check_password(password)?;
    } else {
        ensure!(
            crate::disk::in_initrd()?,
            "Import accounts during offline conversion"
        );
    }
    let machine = keys::recovery_key(machine)?;
    let recovery = keys::recovery_key(recovery)?;
    ensure!(machine != recovery, "Choose a separate home recovery key");
    let (uid, gid) = local(user)?;
    let partition = device()?;
    ensure!(
        size_mib >= 256
            && size_mib
                <= blocks::size_bytes(
                    &blocks::kernel_name(&partition).context("Missing state partition")?
                ) >> 20,
        "Invalid home size"
    );
    ensure!(
        !Path::new(&format!("/run/user/{uid}")).try_exists()?
            && blocks::mount_at(&format!("/var/home/{user}")).is_none(),
        "Sign out first"
    );
    home::with_recovery(&partition, &machine, || {
        let metadata = luks::read(&partition, None, 0)?.context("Missing machine volume")?;
        let trusted_startup = startup::required(&metadata)?;
        registration::directory(Path::new(PRIVATE))?;
        let intent = Path::new(PRIVATE).join(".provision");
        let published = Path::new(DIRECTORY).join(uid.to_string()).try_exists()?;
        let plan = if intent.try_exists()? {
            let plan: Plan = serde_json::from_slice(&fs::read(&intent)?)?;
            ensure!(
                plan.owner.user == user
                    && plan.owner.uid == uid
                    && plan.owner.gid == gid
                    && uuid::is_uuid(&plan.owner.id)
                    && plan.owner.trusted_startup == trusted_startup
                    && plan.slot.is_none() == trusted_startup
                    && plan.machine == metadata.uuid
                    && plan.size_mib == size_mib
                    && plan.import == import,
                "Finish the previous account first"
            );
            plan
        } else {
            ensure!(!published, "Account already registered");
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
                id: uuid::random()?,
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
                slot: if trusted_startup {
                    None
                } else {
                    Some(metadata.free_slot()?)
                },
                machine: metadata.uuid,
                size_mib,
                import,
            };
            paths::write_private(&intent, &serde_json::to_vec(&plan)?)?;
            File::open(PRIVATE)?.sync_all()?;
            plan
        };
        let password = if let Some(password) = password {
            account::DiskKeys::password(&plan.owner.id, password)?
        } else {
            plan.owner.queue()?;
            let id = &plan.owner.id;
            account::DiskKeys::from_seed(
                id,
                &account::DiskKeys::recovery_seed(id, &recovery),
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
                &recovery,
            )?;
            if !trusted_startup {
                account::verify_registration(
                    &partition,
                    &plan.owner.id,
                    &password.machine,
                    &machine,
                )?;
            }
        } else {
            plan.finish(&partition, &machine, &recovery, &password)?;
        }
        fs::remove_file(intent)?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(plan.owner.id)
    })
}
