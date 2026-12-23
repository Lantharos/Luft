use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use hkdf::Hkdf;
use sha2::Sha256;

use super::{Account, home, layout};
use crate::disk::unlock::account;
use crate::paths;
use crate::system::secrets::secret::Secret;

use account::{DiskKeys, ENROLLMENT, RECOVERY_FACTOR};
const ID_SIZE: usize = 24;
const KEY_SIZE: usize = 32;

pub(super) fn authority(root: &Path) -> PathBuf {
    root.join(".enrollment")
}

pub(super) fn enrollment_home_key(user: &Account, root: &Path) -> Result<Secret> {
    let admin = Secret::new(fs::read(authority(root))?);
    if user.trusted_startup {
        Ok(admin)
    } else {
        Ok(Secret::clone(
            &DiskKeys::from_seed(&user.id, &admin, ENROLLMENT)?.home,
        ))
    }
}

pub(super) fn prepare(
    root: &Path,
    user: &Account,
    password: &DiskKeys,
    recovery: &Secret,
) -> Result<()> {
    let path = authority(root);
    let seed = if path.try_exists()? {
        Secret::new(fs::read(&path)?)
    } else {
        let mut bytes = vec![0u8; KEY_SIZE];
        getrandom::fill(&mut bytes)?;
        let random = Secret::new(bytes);
        let stored = if user.trusted_startup {
            Secret::clone(&DiskKeys::from_seed(&user.id, &random, ENROLLMENT)?.home)
        } else {
            random
        };
        paths::write_private(&path, stored.bytes())?;
        File::open(root)?.sync_all()?;
        stored
    };
    if user.trusted_startup {
        let home_key = account::SlotKey::from_secret(seed)?;
        account::attach(
            &user.image(),
            &user.id,
            ENROLLMENT,
            &password.home,
            &home_key,
        )?;
    } else {
        let keys = DiskKeys::from_seed(&user.id, &seed, ENROLLMENT)?;
        account::attach(
            &user.image(),
            &user.id,
            ENROLLMENT,
            &password.home,
            &keys.home,
        )?;
        let personal = super::activation::personal(user, recovery)?;
        if let Some(machine) = user.machine()? {
            account::attach(
                &machine,
                &user.id,
                RECOVERY_FACTOR,
                &password.machine,
                &personal.machine,
            )?;
            account::attach(
                &machine,
                &user.id,
                ENROLLMENT,
                &password.machine,
                &keys.machine,
            )?;
        }
    }
    Ok(())
}

pub(super) fn pending_rotation(root: &Path) -> PathBuf {
    root.join(".enrollment.next")
}

pub(super) fn finish_rotation(
    root: &Path,
    user: &Account,
    password: &DiskKeys,
    partition: &Path,
) -> Result<()> {
    if pending_rotation(root).try_exists()? {
        rotate(root, user, password, partition)?;
    }
    Ok(())
}

pub(super) fn rotate(
    root: &Path,
    user: &Account,
    password: &DiskKeys,
    partition: &Path,
) -> Result<()> {
    let journal = pending_rotation(root);
    let seed = if journal.try_exists()? {
        let saved = Secret::new(fs::read(&journal)?);
        ensure!(
            saved.bytes().len() == KEY_SIZE,
            "Invalid pending enrollment"
        );
        saved
    } else {
        let mut bytes = vec![0u8; KEY_SIZE];
        getrandom::fill(&mut bytes)?;
        let seed = Secret::new(bytes);
        paths::write_private(&journal, seed.bytes())?;
        File::open(root)?.sync_all()?;
        seed
    };
    let next = DiskKeys::from_seed(&user.id, &seed, ENROLLMENT)?;
    account::recovery::replace_factor(
        &user.image(),
        &user.id,
        ENROLLMENT,
        account::Authority::Password(&password.home),
        &next.home,
    )?;
    if !user.trusted_startup {
        account::recovery::replace_factor(
            partition,
            &user.id,
            ENROLLMENT,
            account::Authority::Password(&password.machine),
            &next.machine,
        )?;
    }
    let stored = if user.trusted_startup {
        &*next.home
    } else {
        &seed
    };
    paths::write_private(&authority(root), stored.bytes())?;
    File::open(root)?.sync_all()?;
    fs::remove_file(journal)?;
    File::open(root)?.sync_all()?;
    Ok(())
}

fn read_key(input: &mut impl Read) -> Result<Secret> {
    let mut data = vec![0; KEY_SIZE];
    input.read_exact(&mut data)?;
    Ok(Secret::new(data))
}

fn device_seed(account: &str, id: &str, material: &Secret) -> Result<Secret> {
    check_id(id)?;
    ensure!(
        material.bytes().len() == KEY_SIZE,
        "Invalid authenticator secret"
    );
    let mut key = vec![0; KEY_SIZE];
    let info = format!("com.lantharos.Luft/disk-unlock/{id}");
    Hkdf::<Sha256>::new(Some(account.as_bytes()), material.bytes())
        .expand(info.as_bytes(), &mut key)
        .expect("32 bytes fits HKDF-SHA256");
    Ok(Secret::new(key))
}

pub(super) fn derive(account: &str, id: &str, material: &Secret) -> Result<DiskKeys> {
    DiskKeys::from_seed(account, &device_seed(account, id, material)?, id)
}

fn check_id(id: &str) -> Result<()> {
    ensure!(
        id.len() == ID_SIZE && id.bytes().all(|b| b.is_ascii_hexdigit()),
        "Invalid authenticator"
    );
    Ok(())
}

pub fn login(user: &str, id: &str) -> Result<()> {
    check_id(id)?;
    let material = read_key(&mut std::io::stdin().lock())?;
    super::open_with(user, id, &material, None, None)
}

fn pending(root: &Path) -> PathBuf {
    root.join(".device-change")
}

fn complete(root: &Path) -> Result<()> {
    fs::remove_file(pending(root))?;
    File::open(root)?.sync_all()?;
    Ok(())
}

#[derive(serde::Deserialize)]
struct Credentials {
    #[serde(default)]
    unlocks_storage: Vec<String>,
}

fn credentials(uid: u32) -> PathBuf {
    PathBuf::from(format!("/var/lib/luft-sign-in/users/{uid}.json"))
}

pub(super) fn retire(owner: &Account) -> Result<()> {
    use crate::system::host::command::Tool;

    if credentials(owner.uid).try_exists()? {
        Tool::new("/usr/libexec/luft-sign-in")
            .arg("retire-account")
            .arg(owner.uid.to_string())
            .status()?;
    }
    let mounted_prints = Path::new("/var/lib/fprint").join(&owner.user);
    if crate::system::host::blocks::mount_at("/var/lib/fprint").is_some()
        && mounted_prints.try_exists()?
    {
        let _ = Tool::new("fprintd-delete").arg(&owner.user).status();
    }
    let backing_prints = Path::new(home::STATE)
        .join("state/os/default/var/lib/fprint")
        .join(&owner.user);
    if backing_prints.try_exists()? {
        fs::remove_dir_all(backing_prints)?;
    }
    Ok(())
}

fn committed(uid: u32, id: &str) -> Result<bool> {
    let path = credentials(uid);
    if !path.try_exists()? {
        return Ok(false);
    }
    let record: Credentials = serde_json::from_slice(&fs::read(path)?)?;
    Ok(record.unlocks_storage.iter().any(|device| device == id))
}

pub(super) fn reconcile(user: &Account, root: &Path, factor: &str) -> Result<()> {
    if !pending(root).try_exists()? {
        return Ok(());
    }
    let change = Secret::new(fs::read(pending(root))?);
    let (bytes, key) = change
        .bytes()
        .split_at_checked(ID_SIZE)
        .context("Missing device identifier")?;
    let id = std::str::from_utf8(bytes)?;
    check_id(id)?;
    if key.is_empty() {
        if let Some(machine) = user.machine()? {
            account::detach(&machine, &user.id, id)?;
        }
        account::detach(&user.image(), &user.id, id)?;
    } else {
        ensure!(key.len() == KEY_SIZE, "Invalid pending enrollment");
        if committed(user.uid, id)? {
            return complete(root);
        }
        let key = DiskKeys::from_seed(&user.id, &Secret::new(key.to_vec()), id)?;
        if let Some(machine) = user.machine()? {
            account::cancel(&machine, &user.id, id, &key.machine)?;
        }
        account::cancel(&user.image(), &user.id, id, &key.home)?;
    }
    complete(root)?;
    ensure!(id != factor, "Device enrollment was cancelled");
    Ok(())
}

pub(super) fn change(uid: u32, enroll: bool, input: &mut impl Read) -> Result<()> {
    let mut bytes = [0; ID_SIZE];
    input.read_exact(&mut bytes)?;
    let id = std::str::from_utf8(&bytes)?;
    check_id(id)?;
    let material = enroll.then(|| read_key(input)).transpose()?;
    let _lock = layout::wait_claim()?;
    let user = Account::read(uid)?;
    ensure!(user.active()?, "Sign in before changing devices");
    ensure!(
        !user.changing().try_exists()?,
        "Finish changing the password"
    );
    let mount = home::home(&user.id).0;
    let root = Path::new(&mount);
    ensure!(
        !pending_rotation(root).try_exists()?,
        "Sign in with your password first"
    );
    reconcile(&user, root, "")?;
    let machine = user.machine()?;
    let image = user.image();
    let mut output = std::io::stdout().lock();
    if let Some(material) = material {
        ensure!(!committed(uid, id)?, "Device already enrolled");
        let admin = Secret::new(fs::read(authority(root))?);
        let authority = machine
            .as_ref()
            .map(|_| DiskKeys::from_seed(&user.id, &admin, ENROLLMENT))
            .transpose()?;
        let seed = device_seed(&user.id, id, &material)?;
        let key = DiskKeys::from_seed(&user.id, &seed, id)?;
        let record = Secret::new([id.as_bytes(), seed.bytes()].concat());
        paths::write_private(&pending(root), record.bytes())?;
        File::open(root)?.sync_all()?;
        let mut stage = || -> Result<()> {
            let home_key = authority.as_ref().map_or(&admin, |keys| &*keys.home);
            account::attach(&image, &user.id, id, home_key, &key.home)?;
            if let Some((machine, admin)) = machine.as_ref().zip(authority.as_ref()) {
                account::attach(machine, &user.id, id, &admin.machine, &key.machine)?;
            }
            output.write_all(b"R")?;
            output.flush()?;
            let mut answer = [0];
            input.read_exact(&mut answer)?;
            ensure!(answer == *b"Y", "Enrollment cancelled");
            Ok(())
        };
        if let Err(error) = stage() {
            reconcile(&user, root, "")?;
            return Err(error);
        }
        complete(root)?;
    } else {
        paths::write_private(&pending(root), id.as_bytes())?;
        File::open(root)?.sync_all()?;
        reconcile(&user, root, "")?;
    }
    output.write_all(b"D")?;
    Ok(())
}
