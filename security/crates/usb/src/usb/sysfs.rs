use std::fs;
use std::path::{Path, PathBuf};

use super::descriptors::Function;

const BUS: &str = "/sys/bus/usb";
const DEVICES: &str = "/sys/bus/usb/devices";
const PARAMETERS: &str = "/sys/module/usbcore/parameters";
const DEFAULT_POLICY: &str = "authorized_default";
const SYSTEM_POLICY: &str = "/run/portguard/system-policy";
const VENDOR_SPECIFIC: u8 = 0xff;
const MEDIA_TRANSFER: &str = "MTP";
const FIXED: &str = "fixed";
const UNNAMED: &str = "USB device";

pub struct Device {
    path: PathBuf,
}

pub struct Interface {
    name: String,
    path: PathBuf,
}

pub struct Bus {
    path: PathBuf,
}

fn read(path: &Path, attribute: &str) -> Option<String> {
    let value = fs::read_to_string(path.join(attribute)).ok()?;
    Some(value.trim().to_owned()).filter(|value| !value.is_empty())
}

fn write(path: &Path, attribute: &str, value: &str) {
    let file = path.join(attribute);
    if let Err(error) = fs::write(&file, value) {
        eprintln!("Couldn't write {value} to {}: {error}", file.display());
    }
}

fn is_authorized(path: &Path) -> bool {
    read(path, "authorized").as_deref() != Some("0")
}

fn authorize(path: &Path) {
    write(path, "authorized", "1");
}

fn deauthorize(path: &Path) {
    write(path, "authorized", "0");
}

fn hex(path: &Path, attribute: &str) -> Option<u16> {
    u16::from_str_radix(&read(path, attribute)?, 16).ok()
}

fn entries(path: &Path) -> impl Iterator<Item = String> {
    fs::read_dir(path)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
}

pub fn is_root_hub(id: &str) -> bool {
    id.starts_with("usb")
}

impl Device {
    pub fn named(id: &str) -> Self {
        Self {
            path: Path::new(DEVICES).join(id),
        }
    }

    pub fn ids() -> impl Iterator<Item = String> {
        entries(Path::new(DEVICES)).filter(|id| !id.contains(':'))
    }

    pub fn is_authorized(&self) -> bool {
        is_authorized(&self.path)
    }

    pub fn authorize(&self) {
        authorize(&self.path);
    }

    pub fn deauthorize(&self) {
        deauthorize(&self.path);
    }

    pub fn vendor_product(&self) -> Option<(u16, u16)> {
        Some((hex(&self.path, "idVendor")?, hex(&self.path, "idProduct")?))
    }

    pub fn serial(&self) -> String {
        read(&self.path, "serial").unwrap_or_default()
    }

    pub fn number(&self) -> Option<String> {
        read(&self.path, "devnum")
    }

    pub fn is_fixed(&self) -> bool {
        read(&self.path, "removable").as_deref() == Some(FIXED)
    }

    pub fn announce(&self) {
        write(&self.path, "uevent", "add");
    }

    pub fn descriptors(&self) -> Option<Vec<u8>> {
        fs::read(self.path.join("descriptors")).ok()
    }

    pub fn interfaces(&self) -> impl Iterator<Item = Interface> {
        entries(&self.path)
            .filter(|name| name.contains(':'))
            .map(|name| Interface {
                path: self.path.join(&name),
                name,
            })
    }

    pub fn name(&self) -> String {
        let product = read(&self.path, "product");
        match (read(&self.path, "manufacturer"), product) {
            (Some(maker), Some(product)) if !product.starts_with(&maker) => {
                format!("{maker} {product}")
            }
            (_, Some(product)) => product,
            (Some(maker), None) => maker,
            (None, None) => UNNAMED.to_owned(),
        }
    }
}

impl Interface {
    pub fn is_authorized(&self) -> bool {
        is_authorized(&self.path)
    }

    pub fn authorize(&self) {
        authorize(&self.path);
        write(Path::new(BUS), "drivers_probe", &self.name);
    }

    pub fn deauthorize(&self) {
        deauthorize(&self.path);
    }

    /// Whether a drive behind this part is in use, as the one the system runs from is.
    pub fn holds_system(&self) -> bool {
        super::system_disk::in_use(&self.path)
    }

    pub fn is_drive(&self, function: Function) -> bool {
        function.is_drive()
            || (function.class == VENDOR_SPECIFIC
                && read(&self.path, "interface").as_deref() == Some(MEDIA_TRANSFER))
    }

    pub fn function(&self) -> Option<Function> {
        let number = |attribute| u8::from_str_radix(&read(&self.path, attribute)?, 16).ok();
        Some(Function {
            class: number("bInterfaceClass")?,
            subclass: number("bInterfaceSubClass")?,
            protocol: number("bInterfaceProtocol")?,
        })
    }
}

impl Bus {
    pub fn named(id: &str) -> Self {
        Self {
            path: Path::new(DEVICES).join(id),
        }
    }

    pub fn all() -> impl Iterator<Item = Self> {
        Device::ids()
            .filter(|id| is_root_hub(id))
            .map(|id| Self::named(&id))
    }

    pub fn hold(&self, devices: bool, parts: bool) {
        let devices = if devices { "0" } else { system_policy() };
        write(&self.path, "authorized_default", devices);
        write(
            &self.path,
            "interface_authorized_default",
            if parts { "0" } else { "1" },
        );
    }
}

fn policy(value: &str) -> &'static str {
    match value.trim() {
        "0" => "0",
        "2" => "2",
        _ => "1",
    }
}

fn system_policy() -> &'static str {
    read(Path::new(PARAMETERS), DEFAULT_POLICY).map_or("1", |value| policy(&value))
}

/// Has buses that appear from now on, such as a dock's, hold their devices
/// from the start, while their own root hubs connect as part of the computer.
/// The policy the system had is kept in `/run`, so it comes back with
/// [`welcome_on_new_buses`] even after this service restarted, and a service
/// that never comes back leaves new buses holding.
pub fn hold_on_new_buses() {
    let kept = Path::new(SYSTEM_POLICY);
    if !kept.exists()
        && let Err(error) = fs::write(kept, system_policy())
    {
        eprintln!("Couldn't keep the system's USB policy, so new USB buses aren't held: {error}");
        return;
    }
    write(Path::new(PARAMETERS), DEFAULT_POLICY, "0");
}

pub fn welcome_on_new_buses() {
    let Ok(kept) = fs::read_to_string(SYSTEM_POLICY) else {
        return;
    };
    write(Path::new(PARAMETERS), DEFAULT_POLICY, policy(&kept));
    if let Err(error) = fs::remove_file(SYSTEM_POLICY) {
        eprintln!("Couldn't forget the kept USB policy: {error}");
    }
}
