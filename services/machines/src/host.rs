//! What this computer offers machines: the UEFI firmware QEMU describes, a
//! graphics card to draw with, and what its processor does for Windows.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use luft_machines::graphics;
use luft_machines::types::Memory;
use serde::Deserialize;
use tokio::sync::OnceCell;

const DESCRIPTORS: &str = "/usr/share/qemu/firmware";
const KVM_CREATE_VM: libc::c_ulong = 0xae01;
const KVM_CREATE_VCPU: libc::c_ulong = 0xae41;
const KVM_GET_TSC_KHZ: libc::c_ulong = 0xaea3;
const MEMINFO: &str = "/proc/meminfo";
const HUGE_PAGE_KB: u64 = 2048;
const APIC_VIRTUALIZATION: [&str; 2] = [
    "/sys/module/kvm_amd/parameters/avic",
    "/sys/module/kvm_intel/parameters/enable_apicv",
];

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Flash {
    pub path: PathBuf,
    pub format: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Firmware {
    pub code: Flash,
    pub vars: Flash,
}

#[derive(Clone, Debug)]
pub struct Host {
    machine: OnceCell<String>,
    pub firmware: Firmware,
    pub secure_firmware: Firmware,
    /// The Secure Boot firmware's settings without Microsoft's keys, so it
    /// starts with Secure Boot off, for drivers Windows only loads in test mode.
    pub unenforced_vars: Flash,
    /// The render node of the graphics card displays are drawn with.
    pub render_node: Option<PathBuf>,
    /// Whether that card is a real one Venus can pass through.
    pub venus: bool,
    /// How fast the processor's time stamp counter runs, which a machine
    /// needs to be told to keep it invariant across sleep and wake.
    pub tsc_khz: Option<u32>,
    /// Whether KVM virtualizes the interrupt controller in hardware.
    pub apic_virtualization: bool,
    /// The memory a machine sees unless it's limited, in MB: most of the
    /// computer's, which it only takes as it uses it.
    pub memory_mb: u32,
    /// The computer's threads, which Linux machines see as processors.
    pub processors: u32,
    /// The computer's physical cores, which Windows machines see as
    /// processors: Windows spins on locks held by processors the computer
    /// may not be running, and one per core leaves the computer room.
    pub cores: u32,
}

#[derive(Deserialize)]
struct Descriptor {
    #[serde(rename = "interface-types")]
    interfaces: Vec<String>,
    mapping: Mapping,
    targets: Vec<Target>,
    features: Vec<String>,
}

#[derive(Deserialize)]
struct Mapping {
    device: String,
    #[serde(default)]
    mode: Option<String>,
    executable: Option<File>,
    #[serde(rename = "nvram-template")]
    template: Option<File>,
}

#[derive(Deserialize)]
struct File {
    filename: PathBuf,
    format: String,
}

#[derive(Deserialize)]
struct Target {
    architecture: String,
    machines: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Boot {
    Plain,
    Secure,
    Unenforced,
}

impl Descriptor {
    fn usable(&self, boot: Boot) -> bool {
        let has = |feature: &str| self.features.iter().any(|found| found == feature);
        self.interfaces == ["uefi"]
            && self.mapping.device == "flash"
            && self.mapping.mode.as_deref().unwrap_or("split") == "split"
            && self.targets.iter().any(|target| {
                target.architecture == "x86_64"
                    && target
                        .machines
                        .iter()
                        .any(|machine| machine.starts_with("pc-q35"))
            })
            && has("secure-boot") == (boot != Boot::Plain)
            && has("enrolled-keys") == (boot == Boot::Secure)
            && !has("amd-sev-snp")
            && !has("intel-tdx")
    }

    fn firmware(&self) -> Option<Firmware> {
        let flash = |file: &File| Flash {
            path: file.filename.clone(),
            format: file.format.clone(),
        };
        Some(Firmware {
            code: flash(self.mapping.executable.as_ref()?),
            vars: flash(self.mapping.template.as_ref()?),
        })
    }
}

fn descriptors(folder: &Path) -> Result<Vec<Descriptor>> {
    let mut files: Vec<PathBuf> = fs::read_dir(folder)
        .with_context(|| format!("QEMU's firmware isn't installed in {}", folder.display()))?
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "json")
        })
        .collect();
    files.sort();
    Ok(files
        .iter()
        .filter_map(|path| serde_json::from_str(&fs::read_to_string(path).ok()?).ok())
        .collect())
}

/// The firmware QEMU's descriptors name first for a q35 machine, the same way
/// libvirt picks it, with or without Secure Boot and Microsoft's keys.
fn firmware(descriptors: &[Descriptor], boot: Boot) -> impl Iterator<Item = Firmware> {
    descriptors
        .iter()
        .filter(move |descriptor| descriptor.usable(boot))
        .filter_map(Descriptor::firmware)
}

/// The time stamp counter's rate KVM gives a new processor, asked from a
/// throwaway virtual machine.
fn tsc_khz() -> Option<u32> {
    let kvm = fs::File::open("/dev/kvm").ok()?;
    // SAFETY: KVM ioctls on fds this function owns, each closed on return.
    unsafe {
        let machine = libc::ioctl(std::os::fd::AsRawFd::as_raw_fd(&kvm), KVM_CREATE_VM, 0);
        if machine < 0 {
            return None;
        }
        let machine = <std::os::fd::OwnedFd as std::os::fd::FromRawFd>::from_raw_fd(machine);
        let processor = libc::ioctl(
            std::os::fd::AsRawFd::as_raw_fd(&machine),
            KVM_CREATE_VCPU,
            0,
        );
        if processor < 0 {
            return None;
        }
        let processor = <std::os::fd::OwnedFd as std::os::fd::FromRawFd>::from_raw_fd(processor);
        let khz = libc::ioctl(std::os::fd::AsRawFd::as_raw_fd(&processor), KVM_GET_TSC_KHZ);
        u32::try_from(khz).ok().filter(|khz| *khz > 0)
    }
}

fn apic_virtualization() -> bool {
    APIC_VIRTUALIZATION
        .iter()
        .any(|path| fs::read_to_string(path).is_ok_and(|value| matches!(value.trim(), "Y" | "1")))
}

fn cores() -> Option<u32> {
    let siblings: std::collections::HashSet<String> = fs::read_dir("/sys/devices/system/cpu")
        .ok()?
        .filter_map(|entry| {
            fs::read_to_string(entry.ok()?.path().join("topology/core_cpus_list")).ok()
        })
        .collect();
    u32::try_from(siblings.len())
        .ok()
        .filter(|&cores| cores > 0)
}

/// The versioned machine type an unversioned one such as `q35` stands for.
async fn versioned(machine: &str) -> Result<String> {
    let listed = tokio::process::Command::new("qemu-system-x86_64")
        .args(["-machine", "help"])
        .output()
        .await
        .context("QEMU isn't installed")?;
    String::from_utf8_lossy(&listed.stdout)
        .lines()
        .filter_map(|line| line.split_once(' '))
        .find(|(name, _)| *name == machine)
        .and_then(|(_, about)| {
            let (_, alias) = about.rsplit_once("(alias of ")?;
            Some(alias.trim_end().strip_suffix(')')?.to_owned())
        })
        .with_context(|| format!("QEMU names no version of its {machine} machine"))
}

fn meminfo(field: &str) -> Option<u64> {
    fs::read_to_string(MEMINFO).ok()?.lines().find_map(|line| {
        line.strip_prefix(field)?
            .strip_prefix(':')?
            .trim()
            .trim_end_matches("kB")
            .trim()
            .parse()
            .ok()
    })
}

/// Whether the kernel has enough free 2 MB huge pages set aside for `mb`.
pub fn huge_pages_for(mb: u32) -> bool {
    meminfo("Hugepagesize") == Some(HUGE_PAGE_KB)
        && meminfo("HugePages_Free").is_some_and(|free| free * HUGE_PAGE_KB >= u64::from(mb) * 1024)
}

/// The full name of the person this service runs for, from their account.
pub fn real_name() -> Option<String> {
    let mut entry: libc::passwd = unsafe { std::mem::zeroed() };
    let mut found: *mut libc::passwd = std::ptr::null_mut();
    let mut buffer = vec![0 as libc::c_char; 4096];
    // SAFETY: getpwuid_r writes the record into entry and its strings into
    // buffer, both of which outlive the reads below.
    unsafe {
        libc::getpwuid_r(
            libc::getuid(),
            &mut entry,
            buffer.as_mut_ptr(),
            buffer.len(),
            &mut found,
        );
        if found.is_null() || entry.pw_gecos.is_null() {
            return None;
        }
        let gecos = std::ffi::CStr::from_ptr(entry.pw_gecos).to_string_lossy();
        let name = gecos.split(',').next().unwrap_or_default().trim();
        (!name.is_empty()).then(|| name.to_owned())
    }
}

impl Host {
    pub fn discover() -> Result<Self> {
        let descriptors = descriptors(Path::new(DESCRIPTORS))?;
        let insecure = firmware(&descriptors, Boot::Plain)
            .next()
            .context("QEMU names no UEFI firmware for q35 machines")?;
        let secure = firmware(&descriptors, Boot::Secure)
            .next()
            .context("QEMU names no UEFI firmware with Secure Boot for q35 machines")?;
        let unenforced = firmware(&descriptors, Boot::Unenforced)
            .find(|unenforced| unenforced.code == secure.code)
            .context("QEMU names no settings for its Secure Boot firmware without keys")?;
        let card = graphics::render_nodes().into_iter().next();
        let processors = std::thread::available_parallelism().map_or(1, |threads| {
            u32::try_from(threads.get()).unwrap_or(u32::MAX)
        });
        Ok(Self {
            machine: OnceCell::new(),
            firmware: Firmware {
                code: insecure.code,
                vars: secure.vars.clone(),
            },
            secure_firmware: secure,
            unenforced_vars: unenforced.vars,
            venus: card.as_ref().is_some_and(|card| card.hardware),
            render_node: card.map(|card| card.path),
            tsc_khz: tsc_khz(),
            apic_virtualization: apic_virtualization(),
            memory_mb: Memory::shared_mb(meminfo("MemTotal").unwrap_or(0) / 1024),
            processors,
            cores: cores().unwrap_or(processors),
        })
    }

    /// The machine type new machines get, by its versioned name, such as
    /// `pc-q35-11.1`: what `q35` means changes with QEMU's version. QEMU is
    /// only asked once a machine starts.
    pub async fn machine(&self) -> Result<&str> {
        self.machine
            .get_or_try_init(|| versioned("q35"))
            .await
            .map(String::as_str)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn descriptor(features: &[&str], code: &str) -> String {
        serde_json::json!({
            "interface-types": ["uefi"],
            "mapping": {
                "device": "flash",
                "executable": { "filename": code, "format": "qcow2" },
                "nvram-template": { "filename": format!("{code}.vars"), "format": "qcow2" }
            },
            "targets": [{ "architecture": "x86_64", "machines": ["pc-q35-*"] }],
            "features": features
        })
        .to_string()
    }

    #[test]
    fn firmware_is_picked_by_secure_boot_and_microsoft_s_keys() {
        let folder = tempfile::tempdir().unwrap();
        let write = |name: &str, text: String| fs::write(folder.path().join(name), text).unwrap();
        write(
            "10-secure-blank.json",
            descriptor(&["secure-boot"], "blank"),
        );
        write(
            "20-snp.json",
            descriptor(&["amd-sev-snp", "secure-boot", "enrolled-keys"], "snp"),
        );
        write(
            "30-secure.json",
            descriptor(&["secure-boot", "enrolled-keys"], "secure"),
        );
        write("40-plain.json", descriptor(&[], "plain"));
        let descriptors = descriptors(folder.path()).unwrap();
        let found = |boot| firmware(&descriptors, boot).next().unwrap();
        assert_eq!(found(Boot::Secure).code.path, Path::new("secure"));
        assert_eq!(found(Boot::Unenforced).code.path, Path::new("blank"));
        assert_eq!(found(Boot::Plain).code.path, Path::new("plain"));
    }
}
