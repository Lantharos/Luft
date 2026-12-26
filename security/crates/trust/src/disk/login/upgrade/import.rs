use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use crate::disk::home;
use crate::disk::login::account::{Account, DIRECTORY, PRIVATE, local, private_dir};
use crate::disk::login::partition::device;
use crate::disk::login::people::provision;
use crate::disk::login::people::provision::{Sponsor, enroll};
use crate::disk::unlock::{account, keys, luks, startup};
use crate::paths;
use crate::system::secrets::secret::Secret;

const IMPORT: &str = "/sysroot/luft-importing";

/// What the previous version built from the system packages and downloaded for them, which
/// the new one builds again from their list.
const BUILT: [&str; 2] = [
    "lib/luft/system-packages/builds",
    "cache/luft/system-packages",
];

/// How many homes move before the one of `user`, and how many do in all.
pub(in crate::disk::login) fn moved(user: &str) -> Result<(u64, u64)> {
    let users: Vec<String> = serde_json::from_slice(&fs::read(IMPORT)?)?;
    let before = users.iter().position(|importing| importing == user);
    Ok((
        before.context("Unexpected account")? as u64,
        users.len() as u64,
    ))
}

pub fn import_accounts(users: &[String], phrases: &[Secret]) -> Result<()> {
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
    for user in users {
        ensure!(ids.insert(local(user)?.0), "Duplicate account");
    }
    let partition = device()?;
    let progress = Path::new(IMPORT);
    let plan = serde_json::to_vec(users)?;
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
            let var = Path::new(home::STATE).join("state/os/default/var");
            let folders = fs::read_dir(var.join("home"))?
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
            for built in BUILT.map(|folder| var.join(folder)) {
                if built.try_exists()? {
                    fs::remove_dir_all(built)?;
                }
            }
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
                owner.verify()?;
                ensure!(
                    owner.pending(PRIVATE)? && owner.pending(DIRECTORY)?,
                    "Expected an imported account"
                );
                account::verify_recovery(&owner.image(), personal)?;
                Ok(provision::pending_owner()?.is_none_or(|pending| pending != owner))
            })?;
            if finished {
                continue;
            }
        }
        ensure!(!complete, "Incomplete account import");
        enroll(
            user,
            if index == 0 {
                Sponsor::Initial(Some(&phrases[0]))
            } else {
                Sponsor::Recovery(&users[0], &phrases[1])
            },
            personal,
            None,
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
                private_dir(&folder)?;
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
