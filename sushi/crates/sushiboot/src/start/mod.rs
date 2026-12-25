mod boot_next;
pub mod firmware;
mod image;
mod linux;

use crate::entries::{Action, BootEntry, LUFT, WINDOWS};

const MEASURED_BY_THE_FIRMWARE: [&str; 2] = [LUFT, WINDOWS];

pub fn start(entry: &BootEntry) -> uefi::Result<()> {
    match &entry.action {
        Action::Linux {
            linux,
            initrd,
            options,
        } => linux::start(entry.volume, linux, initrd.as_deref(), options),
        Action::Efi { path, options } => {
            if MEASURED_BY_THE_FIRMWARE
                .iter()
                .any(|loader| path.eq_ignore_ascii_case(loader))
            {
                let _ = boot_next::restart_into_firmware_entry(entry.volume, path);
            }
            image::start(image::load(entry.volume, path)?, options)
        }
        Action::FirmwareSetup => firmware::reboot_to_setup(),
    }
}
