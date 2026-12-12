//! Installing a Luft image onto a drive without root on this computer: a
//! helper machine started from the image itself runs the image's own
//! installer onto an empty drive, as Install Luft would.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use goblin::pe::PE;
use luft_machines::types::Account;
use rand::RngExt;
use serde::{Deserialize, Serialize};

use super::image::{Image, podman};
use crate::files;
use crate::hub::Hub;
use crate::qemu;
use crate::qemu::args::{vars_file, vars_template};

const INSTALL: &str = include_str!("vm/install.sh");
const SERVICE: &str = include_str!("vm/install.service");
const USER: &str = "luft";
const DISK_GB: u32 = 64;
const HELPER_MEMORY_MB: u32 = 6144;
const INSTALL_WITHIN: std::time::Duration = std::time::Duration::from_secs(1800);

#[derive(Clone, Serialize, Deserialize)]
pub struct Base {
    pub key: String,
    pub image: String,
    pub account: Account,
}

/// Every image installed so far.
pub fn installed(hub: &Hub) -> Result<Vec<Base>> {
    let Ok(folders) = std::fs::read_dir(hub.paths.bases()) else {
        return Ok(Vec::new());
    };
    Ok(folders
        .filter_map(|folder| std::fs::read_to_string(folder.ok()?.path().join("base.toml")).ok())
        .filter_map(|text| toml::from_str(&text).ok())
        .collect())
}

pub fn disk(hub: &Hub, key: &str) -> PathBuf {
    hub.paths.bases().join(key).join("disk.qcow2")
}

pub fn vars(hub: &Hub, key: &str) -> PathBuf {
    vars_file(&hub.paths.bases().join(key), &hub.host)
}

pub fn password() -> String {
    const LETTERS: &[u8] = b"abcdefghijkmnpqrstuvwxyz23456789";
    let mut random = rand::rng();
    (0..12)
        .map(|_| LETTERS[random.random_range(0..LETTERS.len())] as char)
        .collect()
}

async fn tool(program: &str, arguments: &[&str]) -> Result<()> {
    let output = tokio::process::Command::new(program)
        .args(arguments)
        .stdin(std::process::Stdio::null())
        .output()
        .await
        .with_context(|| format!("{program} isn't installed"))?;
    if !output.status.success() {
        bail!(
            "{program} failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        );
    }
    Ok(())
}

async fn piped(program: &str, arguments: &[&str], input: String) -> Result<()> {
    use tokio::io::AsyncWriteExt;
    let mut child = tokio::process::Command::new(program)
        .args(arguments)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::null())
        .spawn()
        .with_context(|| format!("{program} isn't installed"))?;
    child
        .stdin
        .take()
        .expect("stdin is piped")
        .write_all(input.as_bytes())
        .await?;
    if !child.wait().await?.success() {
        bail!("{program} failed");
    }
    Ok(())
}

/// The kernel and initramfs inside the image's unified kernel image, for
/// starting the helper machine directly.
fn split_startup(efi: &Path, work: &Path) -> Result<()> {
    let bytes = std::fs::read(efi).context("The image has no kernel")?;
    let image = PE::parse(&bytes).context("The image's kernel couldn't be read")?;
    for (section, file) in [(".linux", "vmlinuz"), (".initrd", "initramfs.img")] {
        let found = image
            .sections
            .iter()
            .find(|candidate| candidate.name().is_ok_and(|name| name == section))
            .with_context(|| format!("The image's kernel has no {section}"))?;
        let start = found.pointer_to_raw_data as usize;
        let length = match found.virtual_size {
            0 => found.size_of_raw_data,
            size => size.min(found.size_of_raw_data),
        } as usize;
        std::fs::write(work.join(file), &bytes[start..start + length])?;
    }
    Ok(())
}

async fn source(image: &Image, work: &Path, account: &Account) -> Result<()> {
    let folder = work.join("source");
    std::fs::create_dir_all(&folder)?;
    let archive = folder.join("luft.ociarchive");
    podman(&[
        "save",
        "--quiet",
        "--format",
        "oci-archive",
        "--output",
        &archive.to_string_lossy(),
        &image.reference,
    ])
    .await?;
    std::fs::write(folder.join("install.sh"), INSTALL)?;
    std::fs::write(
        folder.join("account"),
        format!("{}\n{}\n", account.user, account.password),
    )?;
    let size = files::used(&folder) / 1_000_000 + 256;
    tool(
        "mkfs.ext4",
        &[
            "-q",
            "-L",
            "luft-source",
            "-d",
            &folder.to_string_lossy(),
            &work.join("source.img").to_string_lossy(),
            &format!("{size}M"),
        ],
    )
    .await?;
    files::remove(&folder)
}

async fn helper(image: &Image, work: &Path) -> Result<()> {
    tool(
        "podman",
        &[
            "unshare",
            "sh",
            "-c",
            r#"set -e
tree="$(podman image mount "$1")"
mkfs.ext4 -q -F -L luft-helper -d "$tree" "$2/helper.img" 16G
cat "$tree"/boot/EFI/Linux/*.efi >"$2/startup.efi"
podman image unmount "$1" >/dev/null"#,
            "sh",
            &image.reference,
            &work.to_string_lossy(),
        ],
    )
    .await?;
    split_startup(&work.join("startup.efi"), work)?;
    std::fs::write(
        work.join("install.toml"),
        format!(
            "[images.default]\nsource = \"oci-archive:/run/luft-source/luft.ociarchive\"\ntarget = \"{}\"\nsize = {}\n",
            image.follows, image.size
        ),
    )?;
    std::fs::write(work.join("install.service"), SERVICE)?;
    let unit = "/etc/systemd/system/luft-machine-install.service";
    piped(
        "debugfs",
        &["-w", &work.join("helper.img").to_string_lossy(), "-f", "-"],
        format!(
            "rm /usr/lib/installer/install.toml\nwrite {} /usr/lib/installer/install.toml\nwrite {} {unit}\nsymlink /etc/systemd/system/multi-user.target.wants/luft-machine-install.service {unit}\n",
            work.join("install.toml").display(),
            work.join("install.service").display(),
        ),
    )
    .await
}

fn drive(file: &Path, format: &str, read_only: bool) -> [String; 2] {
    [
        "-drive".to_owned(),
        format!(
            "if=virtio,format={format},cache=unsafe,file={}{}",
            file.to_string_lossy().replace(',', ",,"),
            if read_only { ",readonly=on" } else { "" }
        ),
    ]
}

async fn install(hub: &Hub, work: &Path, target: &Path, vars: &Path) -> Result<()> {
    let firmware = &hub.host.firmware;
    let serial = work.join("serial.log");
    let mut arguments: Vec<String> = [
        "-machine",
        "q35,accel=kvm",
        "-cpu",
        "host",
        "-smp",
        "4",
        "-nodefaults",
        "-no-user-config",
        "-display",
        "none",
        "-no-reboot",
        "-nic",
        "none",
    ]
    .map(str::to_owned)
    .into();
    arguments.extend([
        "-m".to_owned(),
        HELPER_MEMORY_MB.to_string(),
        "-drive".to_owned(),
        format!(
            "if=pflash,format={},readonly=on,file={}",
            firmware.code.format,
            firmware.code.path.display()
        ),
        "-drive".to_owned(),
        format!(
            "if=pflash,format={},file={}",
            firmware.vars.format,
            vars.display()
        ),
        "-kernel".to_owned(),
        work.join("vmlinuz").to_string_lossy().into_owned(),
        "-initrd".to_owned(),
        work.join("initramfs.img").to_string_lossy().into_owned(),
        "-append".to_owned(),
        "root=LABEL=luft-helper rw selinux=0 console=ttyS0 systemd.unit=multi-user.target"
            .to_owned(),
        "-serial".to_owned(),
        format!("file:{}", serial.display()),
    ]);
    arguments.extend(drive(&work.join("helper.img"), "raw", false));
    arguments.extend(drive(target, "qcow2", false));
    arguments.extend(drive(&work.join("source.img"), "raw", true));
    let child = tokio::process::Command::new("qemu-system-x86_64")
        .args(&arguments)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .context("QEMU isn't installed")?;
    let finished = tokio::time::timeout(INSTALL_WITHIN, child.wait_with_output())
        .await
        .context("Installing Luft took longer than half an hour")??;
    let log = String::from_utf8_lossy(&std::fs::read(&serial).unwrap_or_default()).into_owned()
        + &String::from_utf8_lossy(&finished.stderr);
    if !finished.status.success() || !log.contains("luft-machine-install: DONE") {
        let reason = log
            .lines()
            .rev()
            .find_map(|line| {
                line.split_once("luft-machine-install: FAIL ")
                    .map(|(_, why)| why.trim().to_owned())
            })
            .unwrap_or_else(|| last_words(&log));
        bail!("Installing Luft failed: {reason}");
    }
    Ok(())
}

/// What the helper machine printed last, for when it stopped without saying why.
fn last_words(log: &str) -> String {
    let lines: Vec<&str> = log
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    lines[lines.len().saturating_sub(4)..].join(" / ")
}

/// The image installed on a drive machines grow from, installed now unless
/// an earlier machine of the same image already did.
pub async fn base(hub: &Hub, image: &Image, progress: impl Fn(f64)) -> Result<Base> {
    let key: String = image.id.chars().take(16).collect();
    let building = hub.building(&format!("base-{key}"));
    let _held = building.lock().await;
    let folder = hub.paths.bases().join(&key);
    let described = folder.join("base.toml");
    if let Ok(text) = std::fs::read_to_string(&described) {
        return Ok(toml::from_str(&text)?);
    }
    let work = hub.paths.work().join(&key);
    files::remove(&work)?;
    files::drive_folder(&work)?;
    let account = Account {
        user: USER.to_owned(),
        password: password(),
    };
    let built = async {
        source(image, &work, &account).await?;
        progress(0.25);
        helper(image, &work).await?;
        progress(0.45);
        let target = work.join("disk.qcow2");
        qemu::blank(&target, DISK_GB).await?;
        let vars = vars_file(&work, &hub.host);
        std::fs::copy(vars_template(&hub.host), &vars)?;
        install(hub, &work, &target, &vars).await?;
        progress(1.0);
        files::drive_folder(&folder)?;
        std::fs::rename(&target, disk(hub, &key))?;
        std::fs::rename(&vars, self::vars(hub, &key))?;
        let base = Base {
            key: key.clone(),
            image: image.reference.clone(),
            account: account.clone(),
        };
        crate::config::write_atomically(&described, toml::to_string(&base)?.as_bytes())?;
        anyhow::Ok(base)
    }
    .await;
    files::remove(&work)?;
    built
}
