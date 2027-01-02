use crate::l10n::L10N;
use luft_i18n::t;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::actions::formatting::{self, Format};
use crate::actions::guard::Guard;
use crate::actions::{hold, mounting};
use crate::udisks::{self, BLOCK, FILESYSTEM, bytes_text};
use luft_app::recovery::Sheet;
use luft_trust::{self as client, DRIVES, Outcome, TRUST};

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
enum EncryptionMethod {
    InPlace,
    Reformat,
    None,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DriveCheck {
    method: EncryptionMethod,
    checks: Vec<client::Check>,
    auto_unlock: String,
}

pub async fn device_of(block: &str) -> Result<String, String> {
    udisks::objects()
        .await?
        .get(block, BLOCK)
        .and_then(|target| target.get::<Vec<u8>>("Device"))
        .map(bytes_text)
        .ok_or_else(|| t!(L10N, "disks-partition-gone"))
}

pub async fn check(block: &str) -> Result<DriveCheck, String> {
    let (method, checks, auto_unlock): (String, Vec<(String, bool, String)>, String) =
        client::call(&DRIVES, "Check", &(device_of(block).await?,)).await?;
    Ok(DriveCheck {
        method: super::parse(method).ok_or_else(|| t!(L10N, "disks-trust-unknown-method"))?,
        checks: checks.into_iter().map(client::Check::from).collect(),
        auto_unlock,
    })
}

pub async fn recovery_key() -> Result<String, String> {
    client::call(&TRUST, "GenerateRecoveryKey", &()).await
}

/// What a partition that was just unlocked holds, once UDisks knows.
pub async fn opened(block: &str) -> Result<Option<String>, String> {
    udisks::noticed(|objects| {
        udisks::cleartext(objects, block)
            .filter(|cleartext| objects.get(cleartext.path, FILESYSTEM).is_some())
            .map(|cleartext| cleartext.path.to_owned())
    })
    .await
}

async fn remount(block: &str) -> Result<(), String> {
    match opened(block).await? {
        Some(cleartext) => mounting::mount(&cleartext).await.map(drop),
        None => Ok(()),
    }
}

pub async fn encrypt(
    block: &str,
    recovery: &str,
    passphrase: &str,
    auto_unlock: bool,
) -> Result<(), String> {
    let device = device_of(block).await?;
    let mounted = mounting::release_all(&udisks::objects().await?, block).await?;
    let started: Result<String, String> = client::call(
        &DRIVES,
        "Encrypt",
        &(device, recovery, passphrase, auto_unlock),
    )
    .await;
    if let Err(error) = started {
        mounting::mount_again(&mounted).await;
        return Err(error);
    }
    if mounted.is_empty() {
        return Ok(());
    }
    remount(block).await
}

pub async fn format(
    block: &str,
    format: Format,
    recovery: &str,
    auto_unlock: bool,
) -> Result<(), String> {
    Guard::spare(block).await?;
    let reason = t!(L10N, "disks-hold-formatting");
    let work = format_encrypted(block, format, recovery, auto_unlock);
    hold::during(&reason, work).await
}

async fn format_encrypted(
    block: &str,
    format: Format,
    recovery: &str,
    auto_unlock: bool,
) -> Result<(), String> {
    let device = device_of(block).await?;
    let unlock = format
        .passphrase
        .clone()
        .filter(|passphrase| !passphrase.is_empty())
        .unwrap_or_else(|| recovery.to_owned());
    formatting::format_partition(
        block,
        &Format {
            passphrase: Some(unlock.clone()),
            remember: false,
            ..format
        },
    )
    .await?;
    client::call(
        &DRIVES,
        "SetUpUnlocking",
        &(device, unlock, recovery, auto_unlock),
    )
    .await
}

pub async fn decrypt(block: &str, unlock: &str) -> Result<Outcome<()>, String> {
    client::unlocking(&DRIVES, "Decrypt", &(device_of(block).await?, unlock)).await
}

pub async fn set_up_unlocking(
    block: &str,
    unlock: &str,
    recovery: &str,
    auto_unlock: bool,
) -> Result<Outcome<()>, String> {
    client::unlocking(
        &DRIVES,
        "SetUpUnlocking",
        &(device_of(block).await?, unlock, recovery, auto_unlock),
    )
    .await
}

pub async fn pause(uuid: &str) -> Result<(), String> {
    client::call(&DRIVES, "Pause", &(uuid,)).await
}

pub async fn resume(uuid: &str, unlock: &str) -> Result<Outcome<()>, String> {
    client::unlocking(&DRIVES, "Resume", &(uuid, unlock)).await
}

pub async fn unlock_with_kept_key(uuid: &str) -> Result<bool, String> {
    let kept = super::state()
        .await?
        .drives
        .get(uuid)
        .is_some_and(|drive| drive.auto_unlock);
    if kept {
        client::call::<_, ()>(&DRIVES, "Unlock", &(uuid,)).await?;
    }
    Ok(kept)
}

pub async fn show_recovery_key(uuid: &str) -> Result<String, String> {
    client::call(&DRIVES, "ShowRecoveryKey", &(uuid,)).await
}

fn sheet<'a>(key: &'a str, name: &str) -> Sheet<'a> {
    Sheet {
        key,
        title: t!(L10N, "disks-recovery-title"),
        subject: t!(
            L10N,
            "disks-recovery-subject",
            drive = name,
            computer = luft_app::recovery::computer()
        ),
        explanation: t!(L10N, "disks-recovery-explanation"),
    }
}

pub async fn save_key(key: &str, name: &str) -> Result<bool, String> {
    sheet(key, name)
        .save(
            &t!(L10N, "disks-recovery-save"),
            &t!(L10N, "disks-recovery-file-name", drive = name),
            None,
            &t!(L10N, "disks-recovery-not-saved"),
        )
        .await
        .map(|saved| saved.is_some())
}

pub async fn print_key(key: &str, name: &str) -> Result<bool, String> {
    sheet(key, name)
        .print(&t!(L10N, "disks-recovery-not-printed"))
        .await
}
