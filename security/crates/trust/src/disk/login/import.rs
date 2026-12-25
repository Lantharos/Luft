use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};

use super::{
    Account, DIRECTORY, PRIVATE, device, home, local,
    provision::{Sponsor, enroll},
    startup,
};
use crate::disk::unlock::{account, keys, luks};
use crate::paths;
use crate::system::secrets::secret::Secret;

const IMPORT: &str = "/sysroot/luft-importing";

pub fn import_accounts(users: &[String], size_mib: u64, phrases: &[Secret]) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()?
            && (1..=15).contains(&users.len())
            && phrases.len() == users.len() + 1,
        "Expected the previous disk key and a personal key for each account"
    );
    let phrases = phrases
        .iter()
        .map(keys::recovery_key)
        .collect::<Result<Vec<_>>>()?;
    for (index, key) in phrases.iter().enumerate() {
        ensure!(
            !phrases[..index].contains(key),
            "Choose a different recovery key for each account"
        );
    }
    let mut ids = BTreeSet::new();
    let mut importing = Vec::with_capacity(users.len());
    for user in users {
        let uid = local(user)?.0;
        ensure!(ids.insert(uid), "Duplicate account");
        importing.push((user.clone(), uid));
    }
    let partition = device()?;
    let progress = Path::new(IMPORT);
    let plan = serde_json::to_vec(&(users, size_mib))?;
    let header = startup::metadata(&partition)?;
    let pending = progress.try_exists()?;
    let complete = !pending && !header.has(luks::RECOVERY);
    if pending {
        ensure!(
            fs::read(progress)? == plan,
            "Finish importing the same accounts"
        );
    } else if !complete {
        let access = account::Access::initial(&partition, &phrases[0])?;
        home::with_access(&partition, &access, || {
            let homes = Path::new(home::STATE).join("state/os/default/var/home");
            let folders = fs::read_dir(homes)?
                .map(|entry| Ok(entry?.file_name()))
                .collect::<Result<BTreeSet<_>>>()?;
            ensure!(
                users
                    .iter()
                    .all(|user| folders.contains(std::ffi::OsStr::new(user))),
                "Expected a home for every account"
            );
            ensure!(
                header.keyslots.len() == 1 && header.has(luks::RECOVERY),
                "Complete machine conversion before importing"
            );
            paths::write_private(progress, &plan)?;
            File::open("/sysroot")?.sync_all()?;
            Ok(())
        })?;
    }
    for (index, user) in users.iter().enumerate() {
        let personal = &phrases[index + 1];
        let uid = local(user)?.0;
        if Path::new(DIRECTORY).join(uid.to_string()).try_exists()? {
            let owner = Account::named(user)?;
            let access = owner.access(&partition, personal)?;
            let finished = home::with_access(&partition, &access, || {
                owner.verify_enrollment(&importing)?;
                ensure!(
                    owner.pending(PRIVATE)? && owner.pending(DIRECTORY)?,
                    "Expected an imported account"
                );
                account::verify_recovery(&owner.image(), personal)?;
                Ok(super::provision::pending_owner()?.is_none_or(|pending| pending != owner))
            })?;
            if finished {
                continue;
            }
        }
        ensure!(!complete, "Incomplete account import");
        enroll(
            user,
            size_mib,
            if index == 0 {
                Sponsor::Initial(Some(&phrases[0]))
            } else {
                Sponsor::Recovery(&users[0], &phrases[1])
            },
            personal,
            None,
            &importing,
        )?;
    }
    ensure!(
        !startup::metadata(&partition)?.has(luks::RECOVERY),
        "Previous disk key is still active"
    );
    for user in users {
        println!("{}", Account::named(user)?.id);
    }
    if !complete {
        let owner = Account::named(&users[0])?;
        let access = owner.access(&partition, &phrases[1])?;
        home::with_access(&partition, &access, || {
            let folder = Path::new(home::STATE).join(".luft-import");
            if folder.try_exists()? {
                super::private_dir(&folder)?;
                if folder.join("shadow").try_exists()? {
                    fs::remove_file(folder.join("shadow"))?;
                }
                fs::remove_dir(folder)?;
                File::open(home::STATE)?.sync_all()?;
            }
            Ok(())
        })?;
        fs::remove_file(progress)?;
        File::open("/sysroot")?.sync_all()?;
    }
    Ok(())
}
