use std::path::Path;

use anyhow::Result;

use super::entry::{self, Entry};
use super::esp::{self, Esp};
use super::files::{self, SECOND_STAGE, SHIM};
use super::options::{self, LoadOption};
use super::{fallback, partition};
use crate::disk::unlock::seal;
use crate::keys::{self, mok};
use crate::system::firmware::efi::{self, SecureBoot};

const BOOT_MENU: &str = "/usr/lib/sushi/efi/SushiBoot.efi";
const FOLDER: &str = "EFI/luft";
const REMOVABLE: &str = "EFI/BOOT";
const REMOVABLE_SHIM: &str = "BOOTX64.EFI";
const CERTIFICATE: &str = "luft.cer";
const ORGANIZATION_CERTIFICATE: &str = "organization.cer";
const NEXT_CERTIFICATE: &str = "luft-next.cer";
const SYSTEMD_BOOT: &str = "EFI/systemd";
const BOOTCTL_FOLDERS: [&str; 3] = ["loader/keys", "loader/entries", "EFI/Linux"];
const LUFT: Entry = Entry {
    label: "Luft",
    loader: "\\EFI\\luft\\shimx64.efi",
};
const WITHOUT_KEY: Entry = Entry {
    label: "Luft without its key",
    loader: fallback::LOADER,
};

fn remove_systemd_boot(esp: &Esp) {
    let _ = std::fs::remove_dir_all(esp.file(SYSTEMD_BOOT));
    for folder in BOOTCTL_FOLDERS {
        let _ = std::fs::remove_dir(esp.file(folder));
    }
}

fn needs_fallback() -> bool {
    mok::enrollment() != mok::Enrollment::Enrolled
}

fn place_fallback(esp: &Esp, options: &mut Vec<LoadOption>) -> Result<bool> {
    let boot = partition::next_to(esp)?;
    if needs_fallback() {
        let changed = fallback::place(esp, &boot)?;
        if efi::booted_with_uefi() {
            WITHOUT_KEY.ensure(esp, options)?;
        }
        Ok(changed)
    } else {
        fallback::remove(esp, &boot);
        if efi::booted_with_uefi() {
            entry::remove(WITHOUT_KEY.label, options)?;
        }
        Ok(false)
    }
}

fn place_when_shipped(esp: &Esp, shipped: &str, name: &str) -> Result<bool> {
    let placed = esp.file(&format!("{FOLDER}/{name}"));
    if Path::new(shipped).exists() {
        return files::copy_if_changed(Path::new(shipped), &placed);
    }
    let _ = std::fs::remove_file(placed);
    Ok(false)
}

pub fn place(esp: &Esp) -> Result<bool> {
    let boot_menu = Path::new(BOOT_MENU);
    let mut changed = files::copy_if_changed(
        Path::new(keys::CERTIFICATE),
        &esp.file(&format!("{FOLDER}/{CERTIFICATE}")),
    )?;
    changed |= place_when_shipped(
        esp,
        keys::ORGANIZATION_CERTIFICATE,
        ORGANIZATION_CERTIFICATE,
    )?;
    changed |= place_when_shipped(esp, keys::NEXT_CERTIFICATE, NEXT_CERTIFICATE)?;
    changed |= files::place_shim_after(boot_menu, &esp.file(FOLDER), SHIM)?;
    changed |= files::place_shim_after(boot_menu, &esp.file(REMOVABLE), REMOVABLE_SHIM)?;
    remove_systemd_boot(esp);
    let mut options = options::all();
    changed |= place_fallback(esp, &mut options)?;
    if efi::booted_with_uefi() {
        LUFT.ensure(esp, &mut options)?;
        arrange_on(&options, &entry::partition_of(esp)?)?;
    }
    Ok(changed)
}

fn waiting_for_key() -> Option<mok::Enrollment> {
    let enrollment = mok::enrollment();
    (efi::secure_boot() == SecureBoot::On && enrollment != mok::Enrollment::Enrolled)
        .then_some(enrollment)
}

fn entries_in_order() -> [Entry; 2] {
    match waiting_for_key() {
        Some(mok::Enrollment::None) => [WITHOUT_KEY, LUFT],
        _ => [LUFT, WITHOUT_KEY],
    }
}

fn arrange_on(options: &[LoadOption], partition: &str) -> Result<()> {
    entry::put_first(&entries_in_order(), options, partition)?;
    if waiting_for_key() == Some(mok::Enrollment::Pending) {
        WITHOUT_KEY.start_next(options, partition)?;
    }
    Ok(())
}

pub fn arrange() -> Result<()> {
    if efi::booted_with_uefi() {
        let options = options::all();
        if let Some(partition) = entry::first_partition(&entries_in_order(), &options) {
            arrange_on(&options, &partition)?;
        }
    }
    Ok(())
}

pub fn install(esp: Option<&Path>) -> Result<()> {
    let esp = match esp {
        Some(path) => esp::at(path)?,
        None => esp::find()?,
    };
    place(&esp)?;
    if efi::booted_with_uefi() {
        entries_in_order()[0].start_next(&options::all(), &entry::partition_of(&esp)?)?;
        arrange()?;
    }
    Ok(())
}

pub fn installed() -> bool {
    esp::find().is_ok_and(|esp| esp.file(&format!("{FOLDER}/{SECOND_STAGE}")).exists())
}

pub fn started_through_menu() -> bool {
    efi::boot_loader().is_some_and(|loader| loader.starts_with("SushiBoot"))
}

pub fn unavailable_reason() -> Option<&'static str> {
    if !Path::new(BOOT_MENU).exists() || !keys::shipped() {
        return Some("Luft's boot menu isn't installed.");
    }
    if esp::find().is_err() {
        return Some("This computer doesn't start from an EFI system partition.");
    }
    None
}

pub fn follow_up() -> Result<()> {
    if !installed() {
        return Ok(());
    }
    if place(&esp::find()?)? {
        eprintln!("Brought shim and Luft's boot menu on the EFI system partition up to date");
        if let Err(error) = seal::link_for_own_startup() {
            eprintln!(
                "Couldn't let the TPM unlock the disk for a start through the new boot menu: {error:#}"
            );
        }
    }
    Ok(())
}

/// Lets a start without Luft's key use the version a restart is about to start.
pub fn follow_update() -> Result<()> {
    if installed() && needs_fallback() {
        let esp = esp::find()?;
        fallback::place(&esp, &partition::next_to(&esp)?)?;
    }
    Ok(())
}
