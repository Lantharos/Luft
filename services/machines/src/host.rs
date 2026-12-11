//! What this computer offers machines: the UEFI firmware QEMU describes, and
//! a graphics card to draw with.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde::Deserialize;

const DESCRIPTORS: &str = "/usr/share/qemu/firmware";
const DRM: &str = "/sys/class/drm";
const SOFTWARE_DRIVERS: [&str; 3] = ["vgem", "virtio_gpu", "vkms"];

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
    pub firmware: Firmware,
    pub secure_firmware: Firmware,
    /// The render node of the graphics card displays are drawn with.
    pub render_node: Option<PathBuf>,
    /// Whether that card is a real one Venus can pass through.
    pub venus: bool,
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

impl Descriptor {
    fn usable(&self, secure: bool) -> bool {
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
            && has("secure-boot") == secure
            && (!secure || has("enrolled-keys"))
            && !has("amd-sev-snp")
            && !has("intel-tdx")
    }

    fn firmware(self) -> Option<Firmware> {
        let flash = |file: File| Flash {
            path: file.filename,
            format: file.format,
        };
        Some(Firmware {
            code: flash(self.mapping.executable?),
            vars: flash(self.mapping.template?),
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
fn firmware(descriptors: Vec<Descriptor>, secure: bool) -> Option<Firmware> {
    descriptors
        .into_iter()
        .find(|descriptor| descriptor.usable(secure))
        .and_then(Descriptor::firmware)
}

fn driver_of(node: &Path) -> Option<String> {
    let driver = fs::read_link(node.join("device/driver")).ok()?;
    Some(driver.file_name()?.to_string_lossy().into_owned())
}

fn render_nodes() -> Vec<(PathBuf, Option<String>)> {
    let mut nodes: Vec<(PathBuf, Option<String>)> = fs::read_dir(DRM)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let name = entry.ok()?.file_name().to_string_lossy().into_owned();
            name.starts_with("renderD").then(|| {
                let driver = driver_of(&Path::new(DRM).join(&name));
                (Path::new("/dev/dri").join(name), driver)
            })
        })
        .collect();
    nodes.sort();
    nodes
}

impl Host {
    pub fn discover() -> Result<Self> {
        let insecure = firmware(descriptors(Path::new(DESCRIPTORS))?, false)
            .context("QEMU names no UEFI firmware for q35 machines")?;
        let secure = firmware(descriptors(Path::new(DESCRIPTORS))?, true)
            .context("QEMU names no UEFI firmware with Secure Boot for q35 machines")?;
        let nodes = render_nodes();
        let hardware = nodes.iter().find(|(_, driver)| {
            driver
                .as_deref()
                .is_some_and(|driver| !SOFTWARE_DRIVERS.contains(&driver))
        });
        Ok(Self {
            firmware: Firmware {
                code: insecure.code,
                vars: secure.vars.clone(),
            },
            secure_firmware: secure,
            render_node: hardware.or(nodes.first()).map(|(node, _)| node.clone()),
            venus: hardware.is_some(),
        })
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
    fn secure_boot_firmware_needs_microsoft_s_keys_and_plain_firmware_has_none() {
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
        let found = |secure| firmware(descriptors(folder.path()).unwrap(), secure).unwrap();
        assert_eq!(found(true).code.path, Path::new("secure"));
        assert_eq!(found(false).code.path, Path::new("plain"));
    }
}
