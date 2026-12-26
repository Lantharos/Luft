pub mod encrypting;
pub mod encryption;
pub mod erasing;
pub mod home;
pub mod layout;
pub mod login;
pub mod moving;
pub mod rekey;
mod requests;
mod splash;
pub mod unclaimed;
pub mod unlock;

use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

use anyhow::{Context, Result};
use luft_meet::resize::Change;

use crate::drives::reencrypt::Progress;
use crate::system::firmware::tpm::Tpm;
use crate::system::host::blocks::{self, Mount};
use crate::system::host::journal;
use unlock::luks::{self, Header};
use unlock::{keys, seal};

pub const ROOT_PARTITION: &str = "/dev/luft-root-partition";
const PHYSICAL_ROOTS: [&str; 2] = ["/sysroot", "/"];

fn in_initrd() -> std::io::Result<bool> {
    Path::new("/etc/initrd-release").try_exists()
}

pub struct SystemDisk {
    pub partition: String,
    pub mapping: Option<String>,
    pub root: Mount,
    pub mounted_at: &'static str,
}

impl SystemDisk {
    pub fn find() -> Result<Self> {
        let (mounted_at, root) = PHYSICAL_ROOTS
            .into_iter()
            .find_map(|path| {
                blocks::mount_at(path)
                    .filter(|mount| mount.source.starts_with("/dev"))
                    .map(|mount| (path, mount))
            })
            .context("The system disk couldn't be found.")?;
        let name =
            blocks::kernel_name(&root.source).context("The system disk couldn't be found.")?;
        let crypt = blocks::dm_uuid(&name).is_some_and(|uuid| uuid.starts_with("CRYPT-LUKS2"));
        let (partition, mapping) = if crypt {
            let partition = blocks::partition_under(&name)
                .context("The encrypted disk has no partition under it.")?;
            (partition, blocks::dm_name(&name))
        } else {
            (name, None)
        };
        Ok(Self {
            partition,
            mapping,
            root,
            mounted_at,
        })
    }

    pub fn device(&self) -> PathBuf {
        blocks::device(&self.partition)
    }

    pub fn size(&self) -> u64 {
        blocks::size_bytes(&self.partition)
    }

    pub fn header(&self) -> Result<Option<Header>> {
        luks::read(&self.device(), None, self.size())
    }
}

pub struct DiskStatus {
    pub device: String,
    pub encrypted: bool,
    pub private_homes: bool,
    pub recovery_users: Vec<String>,
    pub kept_homes: Vec<login::people::Kept>,
    pub encryption_compliant: bool,
    pub encrypting: Option<encrypting::Encrypting>,
    pub getting_new_key: bool,
    pub temporary_key: bool,
    pub can_encrypt: bool,
    pub tpm_unlocks: bool,
    pub unlock: Vec<&'static str>,
    pub recovery_key_stored: bool,
    pub older_recovery_key: bool,
    pub tpm_refused: bool,
    pub secure_boot_changed: bool,
    pub resize: Option<Change>,
    pub moving: moving::Status,
}

fn unlock_methods(header: &Header) -> Vec<&'static str> {
    let mut methods = Vec::new();
    if header.has(luks::TPM2) {
        methods.push("tpm");
        if header.tpm_pin() {
            methods.push("pin");
        }
    }
    if header.has(luks::FIDO2) {
        methods.push("security-key");
    }
    if !header.passphrase_slots().is_empty() {
        methods.push("passphrase");
    }
    if header.has(luks::RECOVERY) {
        methods.push("recovery-key");
    }
    methods
}

pub fn encrypted() -> bool {
    SystemDisk::find().is_ok_and(|disk| {
        disk.header()
            .ok()
            .flatten()
            .is_some_and(|header| encrypting::state(&disk, Some(&header)).is_none())
    })
}

pub fn changing_keys() -> bool {
    encrypting::underway() || rekey::underway()
}

pub fn change_keys(on_battery: &AtomicBool, report: &mut impl FnMut(Progress)) -> Result<bool> {
    let stop = AtomicBool::default();
    if rekey::underway() {
        rekey::run(&stop, report)
    } else {
        encrypting::run(&stop, on_battery, report)
    }
}

pub fn status(tpm: &Tpm) -> Option<DiskStatus> {
    let disk = SystemDisk::find().ok()?;
    let private_homes = login::installed();
    let device = if private_homes {
        login::device_fast().ok()?
    } else {
        disk.device()
    };
    let header = if private_homes {
        unlock::startup::metadata(&device).ok()
    } else {
        disk.header().ok().flatten()
    };
    let encrypting = encrypting::state(&disk, header.as_ref());
    let encrypted = header.is_some() && encrypting.is_none();
    let temporary_key = header
        .as_ref()
        .is_some_and(|header| header.has(unclaimed::temporary::TOKEN));
    let trusted = private_homes
        && header
            .as_ref()
            .is_some_and(|h| matches!(unlock::startup::required(h), Ok(true)));
    let (recovery_users, complete) = header
        .as_ref()
        .filter(|_| private_homes)
        .and_then(|header| login::recovery_users(header).ok())
        .unwrap_or_default();
    let kept_homes = private_homes
        .then(login::people::kept)
        .and_then(Result::ok)
        .unwrap_or_default();
    let rules = luft_policy::Policy::load().encryption;
    let encryption_compliant = !rules.needs_encryption()
        || (encrypted
            && !temporary_key
            && (!rules.needs_recovery() || complete)
            && (!rules.trusted_startup_required || trusted));
    Some(DiskStatus {
        private_homes,
        recovery_users,
        kept_homes,
        encryption_compliant,
        device: device.display().to_string(),
        encrypted,
        encrypting,
        getting_new_key: rekey::state(header.as_ref()),
        temporary_key,
        can_encrypt: encrypting::possible(&disk),
        tpm_unlocks: keys::unavailable_reason(tpm).is_none(),
        unlock: match &header {
            Some(_) if private_homes => {
                if trusted {
                    vec!["tpm"]
                } else {
                    Vec::new()
                }
            }
            Some(header) => unlock_methods(header),
            None => Vec::new(),
        },
        recovery_key_stored: !private_homes && keys::has_escrow(),
        older_recovery_key: keys::escrow_is_older_kind(),
        tpm_refused: header.as_ref().is_some_and(|header| header.has(luks::TPM2))
            && !seal::sealed_this_start()
            && journal::tpm_refused_this_boot(),
        secure_boot_changed: seal::secure_boot_changed(),
        resize: layout::waiting(&disk),
        moving: moving::status(&disk),
    })
}
