use crate::l10n::L10N;
use luft_i18n::t;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::actions::formatting::{self, Format};
use crate::actions::mounting;
use crate::udisks::{self, BLOCK, FILESYSTEM, ROOT, SERVICE, bytes_text};
use luft_app::dbus::{self, objects};
use luft_app::recovery::Sheet;
use luft_trust::{self as client, DRIVES, Outcome, TRUST};
use specta::Type;

const MOUNT_WAIT: Duration = Duration::from_secs(5);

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

async fn mounted(block: &str) -> bool {
    udisks::objects()
        .await
        .ok()
        .and_then(|objects| {
            objects
                .get(block, FILESYSTEM)
                .and_then(|filesystem| filesystem.get::<Vec<Vec<u8>>>("MountPoints"))
        })
        .is_some_and(|points| !points.is_empty())
}

async fn unlocked(block: &str) -> Result<Option<String>, String> {
    let mut changes = objects::signals(dbus::system().await?, SERVICE, ROOT).await?;
    loop {
        let objects = udisks::objects().await?;
        let cleartext = objects
            .implementing(BLOCK)
            .find(|candidate| candidate.link("CryptoBackingDevice").as_deref() == Some(block))
            .filter(|cleartext| objects.get(cleartext.path, FILESYSTEM).is_some())
            .map(|cleartext| cleartext.path.to_owned());
        if cleartext.is_some() || !objects::settle(&mut changes).await {
            return Ok(cleartext);
        }
    }
}

async fn remount(block: &str) -> Result<(), String> {
    match tokio::time::timeout(MOUNT_WAIT, unlocked(block)).await {
        Ok(Ok(Some(cleartext))) => mounting::mount(&cleartext).await.map(drop),
        Ok(Err(error)) => Err(error),
        Ok(Ok(None)) | Err(_) => Ok(()),
    }
}

pub async fn encrypt(
    block: &str,
    recovery: &str,
    passphrase: &str,
    auto_unlock: bool,
) -> Result<(), String> {
    let device = device_of(block).await?;
    let was_mounted = mounted(block).await;
    mounting::release(block).await?;
    let _: String = client::call(
        &DRIVES,
        "Encrypt",
        &(device, recovery, passphrase, auto_unlock),
    )
    .await?;
    if was_mounted {
        remount(block).await?;
    }
    Ok(())
}

pub async fn format(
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
    formatting::format_volume(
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

fn sheet<'a>(key: &'a str, name: &str, explanation: &'a [&'a str]) -> Sheet<'a> {
    Sheet {
        key,
        name: t!(
            L10N,
            "disks-recovery-sheet-name",
            drive = name,
            computer = luft_app::recovery::computer()
        ),
        explanation,
    }
}

pub async fn save_key(key: &str, name: &str) -> Result<bool, String> {
    let explanation = t!(L10N, "disks-recovery-explanation");
    let lines: Vec<&str> = explanation.lines().collect();
    sheet(key, name, &lines)
        .save(&t!(L10N, "disks-recovery-file-name", drive = name), None)
        .await
        .map(|saved| saved.is_some())
}

pub async fn print_key(key: &str, name: &str) -> Result<bool, String> {
    let explanation = t!(L10N, "disks-recovery-explanation");
    let lines: Vec<&str> = explanation.lines().collect();
    sheet(key, name, &lines).print().await
}
