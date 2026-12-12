//! The install disc a Windows machine starts with beside Windows' own: the
//! answer file, the virtio and IVSHMEM drivers where Windows Setup loads
//! them from, and what first-logon setup installs, the 3D graphics driver
//! among it for machines with accelerated graphics.

use std::path::Path;

use anyhow::{Context, Result};
use hadris_fs::sync::{Volume, read_tree};
use hadris_fs::{Content, FileType, MountOptions, NoClock, Node, Tree, TreeEntry};
use hadris_iso::sync::IsoFs;
use hadris_iso::{IsoId, IsoOptions};
use hadris_storage::host::FileDevice;

use super::ivshmem;

const SETUP: &str = include_str!("data/setup.cmd");
const GRAPHICS_SETUP: &str = include_str!("data/graphics.ps1");
const DRIVERS: &str = "$WinPEDriver$";
/// The virtio-win drivers Windows Setup loads, by their folder on its disc.
const LOADED: &[&str] = &[
    "viostor",
    "vioscsi",
    "NetKVM",
    "vioinput",
    "Balloon",
    "vioserial",
    "viorng",
    "viosock",
    "fwcfg",
];
/// The display driver for machines without accelerated graphics, which
/// would otherwise outrank the test-signed 3D one.
const DISPLAY: &str = "viogpudo";
/// Debug symbols, which Windows doesn't need and which would double the disc.
const SYMBOLS: &str = ".pdb";
const PACKAGES: &[(&str, &str)] = &[
    ("virtio-win-gt-x64.msi", "luft/virtio-win-gt-x64.msi"),
    ("guest-agent/qemu-ga-x86_64.msi", "luft/qemu-ga-x86_64.msi"),
];

pub struct Medium<'a> {
    pub answers: String,
    pub virtio: &'a Path,
    pub ivshmem: &'a Path,
    pub guest: &'a Path,
    /// The 3D graphics driver's folder, for machines with accelerated graphics.
    pub graphics: Option<&'a Path>,
}

fn graft(tree: &mut Tree, at: &str, from: TreeEntry<'_>) -> Result<()> {
    tree.insert(at, Node::dir())?;
    for (name, child) in from.children() {
        let path = format!("{at}/{}", String::from_utf8_lossy(name.as_bytes()));
        if child.node().file_type() == FileType::Dir {
            graft(tree, &path, child)?;
        } else if !path.ends_with(SYMBOLS) {
            tree.insert(&path, child.node().clone())?;
        }
    }
    Ok(())
}

fn build_blocking(target: &Path, medium: &Medium) -> Result<()> {
    let virtio = Volume::new(
        IsoFs::mount(FileDevice::open(medium.virtio)?, MountOptions::new())
            .context("The virtio-win disc couldn't be read")?,
    );
    let drivers = read_tree(&virtio, "/")?;
    let mut tree = Tree::new();
    tree.insert(
        "autounattend.xml",
        Node::file(Content::bytes(medium.answers.clone())),
    )?;
    tree.insert(DRIVERS, Node::dir())?;
    let display = medium.graphics.is_none().then_some(DISPLAY);
    for driver in LOADED.iter().copied().chain(display) {
        let found = drivers
            .entry(format!("{driver}/w11/amd64"))
            .with_context(|| format!("The virtio-win disc has no {driver} for Windows 11"))?;
        graft(&mut tree, &format!("{DRIVERS}/{driver}"), found)?;
    }
    tree.insert(format!("{DRIVERS}/ivshmem"), Node::dir())?;
    for (name, bytes) in ivshmem::files(medium.ivshmem)? {
        tree.insert(
            format!("{DRIVERS}/ivshmem/{name}"),
            Node::file(Content::bytes(bytes)),
        )?;
    }
    tree.insert("luft", Node::dir())?;
    tree.insert(
        "luft/setup.cmd",
        Node::file(Content::bytes(SETUP.replace('\n', "\r\n"))),
    )?;
    tree.insert(
        "luft/luft-guest-windows.exe",
        Node::file(hadris_fs::host::file(medium.guest)?),
    )?;
    for (from, to) in PACKAGES {
        let found = drivers
            .get(from)
            .with_context(|| format!("The virtio-win disc has no {from}"))?;
        tree.insert(to, found.clone())?;
    }
    if let Some(graphics) = medium.graphics {
        tree.insert("luft/graphics", Node::dir())?;
        for entry in std::fs::read_dir(graphics)? {
            let path = entry?.path();
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            tree.insert(
                format!("luft/graphics/{name}"),
                Node::file(hadris_fs::host::file(&path)?),
            )?;
        }
        tree.insert(
            "luft/graphics.ps1",
            Node::file(Content::bytes(GRAPHICS_SETUP.replace('\n', "\r\n"))),
        )?;
    }
    let options = IsoOptions::default()
        .with_id(IsoId::Volume, "LUFT_SETUP")
        .with_joliet()
        .with_time(NoClock::TIME);
    let partial = target.with_extension("partial");
    let file = std::fs::File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(true)
        .open(&partial)?;
    hadris_iso::sync::write(FileDevice::new(file)?, &tree, &options)?;
    std::fs::rename(&partial, target)?;
    Ok(())
}

pub async fn build(target: &Path, medium: Medium<'_>) -> Result<()> {
    let target = target.to_path_buf();
    let virtio = medium.virtio.to_path_buf();
    let ivshmem = medium.ivshmem.to_path_buf();
    let guest = medium.guest.to_path_buf();
    let graphics = medium.graphics.map(Path::to_path_buf);
    let answers = medium.answers;
    tokio::task::spawn_blocking(move || {
        build_blocking(
            &target,
            &Medium {
                answers,
                virtio: &virtio,
                ivshmem: &ivshmem,
                guest: &guest,
                graphics: graphics.as_deref(),
            },
        )
    })
    .await?
}
