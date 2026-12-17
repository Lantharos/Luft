use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use sushi_scene::firmware::{self, LOADER_VARIABLES, utf16};
use uefi::runtime::{self, VariableAttributes, VariableVendor};
use uefi::{CStr16, Guid, Handle, cstr16};

use crate::entries::{Catalog, volume};
use crate::menu::Timeout;

const LOADER: VariableVendor = VariableVendor(Guid::parse_or_panic(LOADER_VARIABLES));
const TIMEOUT_ONESHOT: u64 = 1 << 1;
const ENTRY_DEFAULT: u64 = 1 << 2;
const ENTRY_ONESHOT: u64 = 1 << 3;
const BOOT_COUNTING: u64 = 1 << 4;
const XBOOTLDR: u64 = 1 << 5;
const MULTI_PROFILE_UKI: u64 = 1 << 14;

fn text(name: &CStr16) -> Option<String> {
    let (data, _) = runtime::get_variable_boxed(name, &LOADER).ok()?;
    Some(firmware::text(&data))
}

fn announce(name: &CStr16, data: &[u8]) {
    let _ = runtime::set_variable(
        name,
        &LOADER,
        VariableAttributes::BOOTSERVICE_ACCESS | VariableAttributes::RUNTIME_ACCESS,
        data,
    );
}

fn take(name: &CStr16) -> Option<String> {
    let entry = text(name)?;
    let _ = runtime::delete_variable(name, &LOADER);
    Some(entry)
}

pub fn take_oneshot() -> Option<String> {
    take(cstr16!("LoaderEntryOneShot"))
}

pub fn take_timeout() -> Option<Timeout> {
    let value = take(cstr16!("LoaderConfigTimeoutOneShot"))?;
    match value.as_str() {
        "menu-disabled" => Some(Timeout::Disabled),
        "menu-hidden" => Some(Timeout::Hidden),
        "menu-force" => Some(Timeout::Forever),
        _ => match value.parse().ok()? {
            0 => Some(Timeout::Forever),
            seconds => Some(Timeout::Seconds(seconds)),
        },
    }
}

pub fn chosen_default() -> Option<String> {
    text(cstr16!("LoaderEntryDefault"))
}

pub fn describe(catalog: &Catalog, boot_device: Handle) {
    if let Some(partition) = volume::partition_guid(boot_device) {
        announce(cstr16!("LoaderDevicePartUUID"), &utf16(&partition));
    }
    announce(
        cstr16!("LoaderInfo"),
        &utf16(&format!(
            "SushiBoot {}, systemd-boot compatible",
            env!("CARGO_PKG_VERSION")
        )),
    );
    announce(
        cstr16!("LoaderFeatures"),
        &(TIMEOUT_ONESHOT
            | ENTRY_DEFAULT
            | ENTRY_ONESHOT
            | BOOT_COUNTING
            | XBOOTLDR
            | MULTI_PROFILE_UKI)
            .to_le_bytes(),
    );
    let entries: Vec<u8> = catalog
        .entries
        .iter()
        .flat_map(|entry| utf16(&entry.id))
        .collect();
    announce(cstr16!("LoaderEntries"), &entries);
}

pub fn selected(id: &str) {
    announce(cstr16!("LoaderEntrySelected"), &utf16(id));
}

pub fn boot_count_path(path: &str) {
    announce(cstr16!("LoaderBootCountPath"), &utf16(path));
}
