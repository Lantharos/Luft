use std::collections::HashMap;

use zbus::{OwnedVariant, Variant};

use super::status::{SigningKey, Startup};
use crate::anticheat::Readiness;
use crate::disk::DiskStatus;
use crate::disk::login::people::Kept;
use crate::keys::mok;
use crate::system::firmware::tpm::Tpm;

pub type Dict = HashMap<String, OwnedVariant>;

fn dict<const N: usize>(entries: [(&str, Variant<'_>); N]) -> Dict {
    entries
        .into_iter()
        .filter_map(|(key, value)| Some((key.to_owned(), value.try_to_owned().ok()?)))
        .collect()
}

pub fn tpm(tpm: &Tpm) -> Dict {
    dict([
        ("Present", tpm.present.into()),
        ("Version", tpm.version.as_str().into()),
        ("Usable", tpm.usable.into()),
        ("Reason", tpm.reason.as_str().into()),
    ])
}

pub fn signing_key(key: &SigningKey) -> Dict {
    dict([
        ("State", key.enrollment.name().into()),
        (
            "NextKey",
            key.next_key
                .map(mok::Enrollment::name)
                .unwrap_or_default()
                .into(),
        ),
        ("Available", key.available.into()),
        ("Reason", key.reason.as_str().into()),
        ("Missed", key.missed.into()),
        ("MissedThisBoot", key.missed_this_boot.into()),
        ("OtherKeys", key.other_keys.clone().into()),
        ("RemovingOtherKeys", key.removing_other_keys.into()),
    ])
}

pub fn anti_cheat(readiness: &Readiness) -> Dict {
    let checks: Vec<(String, bool, String)> = readiness
        .checks
        .iter()
        .map(|check| {
            (
                check.id.to_owned(),
                check.missing.is_none(),
                check.missing.clone().unwrap_or_default(),
            )
        })
        .collect();
    dict([
        ("Checks", checks.into()),
        ("UsesLuftKey", readiness.uses_luft_key.into()),
    ])
}

pub fn startup(startup: &Startup) -> Dict {
    dict([
        ("Installed", startup.installed.into()),
        ("Measured", startup.measured.into()),
        ("WithoutKey", startup.without_key.into()),
        ("Available", startup.available.into()),
        ("Reason", startup.reason.as_str().into()),
    ])
}

fn kept(homes: &[Kept]) -> Vec<(String, String, u64)> {
    homes
        .iter()
        .map(|home| (home.user.clone(), home.id.clone(), home.size))
        .collect()
}

pub fn disk(disk: Option<&DiskStatus>) -> Dict {
    let Some(disk) = disk else {
        return dict([("Encrypted", false.into())]);
    };
    dict([
        ("Device", disk.device.as_str().into()),
        ("Encrypted", disk.encrypted.into()),
        ("EncryptionCompliant", disk.encryption_compliant.into()),
        ("RecoveryUsers", disk.recovery_users.clone().into()),
        ("KeptHomes", kept(&disk.kept_homes).into()),
        ("TpmUnlocks", disk.tpm_unlocks.into()),
        ("Unlock", disk.unlock.clone().into()),
        ("SecureBootChanged", disk.secure_boot_changed.into()),
    ])
}
