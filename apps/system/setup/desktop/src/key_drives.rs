use std::path::Path;

use luft_app::dbus::{self, objects};
use luft_app::recovery::Sheet;
use luft_disks::mounting;
use luft_disks::udisks::snapshot::{self, Drive, Kind};
use luft_disks::udisks::{self, ROOT, SERVICE};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::L10N;

const LIVE_MEDIUM: &str = "/run/initramfs";
const WRITABLE: [&str; 3] = ["vfat", "exfat", "ntfs"];
const PRODUCT: &str = "/sys/class/dmi/id/product_name";

#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct KeyDrive {
    block: String,
    name: String,
    size: u64,
}

fn holds_this_system(drive: &Drive) -> bool {
    drive.system
        || drive.volumes().any(|volume| {
            volume
                .mount_points
                .iter()
                .any(|point| point.starts_with(LIVE_MEDIUM))
        })
}

fn plugged_in(drive: &Drive) -> bool {
    (drive.removable || matches!(drive.kind, Kind::Usb | Kind::Card))
        && !drive.read_only
        && !holds_this_system(drive)
}

fn listed(snapshot: snapshot::Snapshot) -> Vec<KeyDrive> {
    snapshot
        .drives
        .iter()
        .filter(|drive| plugged_in(drive))
        .flat_map(|drive| {
            drive
                .volumes()
                .filter(|volume| WRITABLE.contains(&volume.fs_type.as_str()))
                .map(move |volume| KeyDrive {
                    block: volume.block.clone(),
                    name: if volume.label.trim().is_empty() {
                        drive.name.clone()
                    } else {
                        volume.label.trim().to_owned()
                    },
                    size: volume.size,
                })
        })
        .collect()
}

/// The drives plugged in that a recovery key can go on.
pub async fn drives() -> Result<Vec<KeyDrive>, String> {
    Ok(listed(snapshot::build(&udisks::objects().await?)))
}

fn this_computer() -> String {
    std::fs::read_to_string(PRODUCT)
        .map(|name| name.trim().to_owned())
        .ok()
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| t!(L10N, "desktop-recovery-this-computer"))
}

pub fn sheet<'a>(key: &'a str, computer: &str) -> Sheet<'a> {
    Sheet {
        key,
        title: t!(L10N, "desktop-recovery-title"),
        subject: t!(L10N, "desktop-recovery-subject", computer = computer),
        explanation: t!(L10N, "desktop-recovery-explanation"),
    }
}

/// Writes the recovery key on the drive, and says what the drive is called.
pub async fn save(key: &str, block: &str) -> Result<String, String> {
    let drive = drives()
        .await?
        .into_iter()
        .find(|drive| drive.block == block)
        .ok_or_else(|| t!(L10N, "desktop-recovery-drive-gone"))?;
    let objects = udisks::objects().await?;
    let mounted = objects
        .get(block, udisks::FILESYSTEM)
        .and_then(|filesystem| filesystem.get::<Vec<Vec<u8>>>("MountPoints"))
        .and_then(|points| points.into_iter().next())
        .map(udisks::bytes_text);
    let folder = match &mounted {
        Some(folder) => folder.clone(),
        None => mounting::mount(block).await?,
    };
    let saved = sheet(key, &this_computer()).save_into(
        Path::new(&folder),
        &t!(L10N, "desktop-recovery-file-name"),
        &t!(L10N, "desktop-recovery-not-saved"),
    );
    if mounted.is_none() {
        mounting::unmount(block).await?;
    }
    saved.map(|_| drive.name)
}

/// Tells which drives a recovery key can go on, now and each time that changes.
pub async fn watch(changed: impl Fn(Vec<KeyDrive>)) -> Result<(), String> {
    let mut changes = objects::signals(dbus::system().await?, SERVICE, ROOT).await?;
    changed(drives().await?);
    while objects::settle(&mut changes).await {
        changed(drives().await?);
    }
    Ok(())
}
