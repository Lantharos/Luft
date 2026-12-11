//! The QEMU command line of a machine: KVM with the host's processor on q35
//! and UEFI, virtio everywhere a guest has drivers for it, memory QEMU can
//! share, and a display other programs reach over D-Bus as peers.

use std::path::{Path, PathBuf};

use luft_machines::guest::{READY_PORT, TOKEN};
use luft_machines::types::{Graphics, Kind};
use serde_json::json;

use crate::config::Config;
use crate::host::{Firmware, Host};

pub const SCREEN_WIDTH: u32 = 1920;
pub const SCREEN_HEIGHT: u32 = 1080;
const VENUS_MEMORY: &str = "4G";
const WINDOWS_CPU: &str = "host,hv_relaxed,hv_vapic,hv_spinlocks=0x1fff,hv_time,hv_vpindex,hv_synic,\
hv_stimer,hv_frequencies,hv_reset,hv_tlbflush,hv_ipi,hv_runtime";

/// Where a machine's memory comes from.
pub enum Memory<'a> {
    /// Fresh memory QEMU can share with the processes that serve its devices.
    Shared,
    /// A template's memory, mapped privately: the machine starts with what
    /// the template had running and only keeps what it changes.
    Template(&'a Path),
    /// A file the memory lives in while a template is made.
    Capture(&'a Path),
}

/// How a drive's writes reach the disk: straight through for drives that
/// are kept, through the page cache without flushing for those thrown away.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Keep {
    Kept,
    Throwaway,
}

pub struct Launch<'a> {
    pub id: &'a str,
    pub config: &'a Config,
    pub host: &'a Host,
    pub run: &'a Path,
    pub disk: &'a Path,
    pub keep: Keep,
    pub vars: &'a Path,
    pub tpm: Option<&'a Path>,
    pub memory: Memory<'a>,
    pub incoming: bool,
    pub cid: u32,
}

struct Profile {
    cpu: &'static str,
    disk: &'static str,
    nic: &'static str,
    input: [&'static str; 2],
    audio: [&'static str; 2],
}

/// Windows has no virtio drivers until virtio-win is installed, so it gets
/// devices it knows; everything else gets virtio.
fn profile(kind: Kind) -> Profile {
    match kind {
        Kind::Windows => Profile {
            cpu: WINDOWS_CPU,
            disk: "nvme,serial=disk",
            nic: "e1000e",
            input: ["usb-tablet,bus=usb.0", "usb-kbd,bus=usb.0"],
            audio: ["ich9-intel-hda", "hda-duplex,audiodev=audio"],
        },
        Kind::Luft | Kind::Disc => Profile {
            cpu: "host,migratable=on",
            disk: "virtio-blk-pci,iothread=io,num-queues=4",
            nic: "virtio-net-pci",
            input: ["virtio-keyboard-pci", "virtio-tablet-pci"],
            audio: ["ich9-intel-hda", "hda-duplex,audiodev=audio"],
        },
    }
}

fn path(path: &Path) -> String {
    path.to_string_lossy().replace(',', ",,")
}

fn blockdev(node: &str, file: &Path, format: &str, keep: Keep, read_only: bool) -> String {
    let direct = keep == Keep::Kept;
    json!({
        "driver": format,
        "node-name": node,
        "read-only": read_only,
        "discard": "unmap",
        "detect-zeroes": if read_only { "off" } else { "unmap" },
        "cache": { "direct": direct, "no-flush": !direct },
        "file": {
            "driver": "file",
            "filename": file,
            "aio": "io_uring",
            "cache": { "direct": direct, "no-flush": !direct },
        },
    })
    .to_string()
}

fn firmware<'a>(launch: &'a Launch) -> &'a Firmware {
    if launch.config.kind == Kind::Windows {
        &launch.host.secure_firmware
    } else {
        &launch.host.firmware
    }
}

fn memory(launch: &Launch, args: &mut Vec<String>) {
    let size = format!("{}M", launch.config.memory_mb);
    let backend = match launch.memory {
        Memory::Shared => format!("memory-backend-memfd,id=ram,size={size},share=on"),
        Memory::Template(ram) => format!(
            "memory-backend-file,id=ram,size={size},mem-path={},share=off,readonly=on,rom=off",
            path(ram)
        ),
        Memory::Capture(ram) => format!(
            "memory-backend-file,id=ram,size={size},mem-path={},share=on",
            path(ram)
        ),
    };
    args.extend(["-object".to_owned(), backend]);
}

fn display(launch: &Launch, args: &mut Vec<String>) {
    let size = format!("xres={SCREEN_WIDTH},yres={SCREEN_HEIGHT}");
    let gpu = match (launch.config.kind, launch.config.graphics) {
        (Kind::Windows, _) => format!("VGA,vgamem_mb=64,edid=on,{size}"),
        (_, Graphics::Accelerated) => {
            format!("virtio-vga-gl,blob=on,hostmem={VENUS_MEMORY},venus=on,edid=on,{size}")
        }
        (_, Graphics::Standard) => format!("virtio-vga,edid=on,{size}"),
    };
    let backend = match &launch.host.render_node {
        Some(node) => format!("dbus,p2p=yes,gl=on,rendernode={}", path(node)),
        None => "dbus,p2p=yes,gl=off".to_owned(),
    };
    args.extend(["-device".to_owned(), gpu, "-display".to_owned(), backend]);
}

fn tpm(launch: &Launch, args: &mut Vec<String>) {
    if launch.tpm.is_none() {
        return;
    }
    args.extend([
        "-chardev".to_owned(),
        format!("socket,id=tpm,path={}", path(&launch.run.join("tpm.sock"))),
        "-tpmdev".to_owned(),
        "emulator,id=tpm,chardev=tpm".to_owned(),
        "-device".to_owned(),
        "tpm-crb,tpmdev=tpm".to_owned(),
    ]);
}

/// The swtpm that keeps a Windows machine's TPM, started before QEMU.
pub fn swtpm(state: &Path, run: &Path) -> Vec<String> {
    vec![
        "swtpm".to_owned(),
        "socket".to_owned(),
        "--tpm2".to_owned(),
        "--daemon".to_owned(),
        "--terminate".to_owned(),
        "--tpmstate".to_owned(),
        format!("dir={}", state.display()),
        "--ctrl".to_owned(),
        format!("type=unixio,path={}", run.join("tpm.sock").display()),
    ]
}

pub fn qemu(launch: &Launch) -> Vec<String> {
    let config = launch.config;
    let profile = profile(config.kind);
    let windows = config.kind == Kind::Windows;
    let firmware = firmware(launch);
    let run = launch.run;
    let mut machine = "q35,accel=kvm,memory-backend=ram,vmport=off".to_owned();
    if windows {
        machine.push_str(",smm=on");
    }
    let mut args: Vec<String> = [
        "qemu-system-x86_64",
        "-nodefaults",
        "-no-user-config",
        "-daemonize",
    ]
    .map(str::to_owned)
    .into();
    args.extend([
        "-name".to_owned(),
        format!(
            "luft-machine-{},process=luft-machine-{},debug-threads=on",
            launch.id, launch.id
        ),
        "-pidfile".to_owned(),
        run.join("qemu.pid").to_string_lossy().into_owned(),
        "-qmp".to_owned(),
        format!("unix:{},server=on,wait=off", path(&run.join("qmp.sock"))),
        "-machine".to_owned(),
        machine,
        "-cpu".to_owned(),
        profile.cpu.to_owned(),
        "-smp".to_owned(),
        config.cpus.to_string(),
        "-m".to_owned(),
        format!("{}M", config.memory_mb),
    ]);
    memory(launch, &mut args);
    if windows {
        args.extend([
            "-global".to_owned(),
            "driver=cfi.pflash01,property=secure,value=on".to_owned(),
            "-global".to_owned(),
            "kvm-pit.lost_tick_policy=discard".to_owned(),
            "-rtc".to_owned(),
            "base=localtime,driftfix=slew".to_owned(),
        ]);
    }
    args.extend([
        "-blockdev".to_owned(),
        json!({ "driver": firmware.code.format, "node-name": "code", "read-only": true,
                "file": { "driver": "file", "filename": firmware.code.path, "read-only": true } })
        .to_string(),
        "-blockdev".to_owned(),
        json!({ "driver": firmware.vars.format, "node-name": "vars",
                "file": { "driver": "file", "filename": launch.vars } })
        .to_string(),
        "-machine".to_owned(),
        "pflash0=code,pflash1=vars".to_owned(),
        "-object".to_owned(),
        "iothread,id=io".to_owned(),
        "-blockdev".to_owned(),
        blockdev("disk", launch.disk, "qcow2", launch.keep, false),
        "-device".to_owned(),
        format!("{},drive=disk,bootindex=0", profile.disk),
    ]);
    if let Some(disc) = &config.disc {
        args.extend([
            "-blockdev".to_owned(),
            blockdev("disc", Path::new(disc), "raw", Keep::Throwaway, true),
            "-device".to_owned(),
            "ide-cd,drive=disc,bus=ide.0,bootindex=1".to_owned(),
        ]);
    }
    display(launch, &mut args);
    args.extend([
        "-device".to_owned(),
        "qemu-xhci,id=usb".to_owned(),
        "-device".to_owned(),
        profile.input[0].to_owned(),
        "-device".to_owned(),
        profile.input[1].to_owned(),
        "-netdev".to_owned(),
        "user,id=net".to_owned(),
        "-device".to_owned(),
        format!("{},netdev=net", profile.nic),
        "-audiodev".to_owned(),
        "pipewire,id=audio".to_owned(),
        "-device".to_owned(),
        profile.audio[0].to_owned(),
        "-device".to_owned(),
        profile.audio[1].to_owned(),
        "-device".to_owned(),
        "virtio-balloon-pci,free-page-reporting=on".to_owned(),
        "-device".to_owned(),
        "virtio-rng-pci".to_owned(),
        "-device".to_owned(),
        format!("vhost-vsock-pci,guest-cid={}", launch.cid),
        "-device".to_owned(),
        "virtio-serial-pci,id=ports".to_owned(),
        "-chardev".to_owned(),
        "null,id=ready".to_owned(),
        "-device".to_owned(),
        format!("virtserialport,id=ready,chardev=ready,name={READY_PORT}"),
        "-fw_cfg".to_owned(),
        format!("name={TOKEN},file={}", path(&run.join("token"))),
    ]);
    tpm(launch, &mut args);
    if launch.incoming {
        args.extend(["-S".to_owned(), "-incoming".to_owned(), "defer".to_owned()]);
    }
    args
}

pub fn vars_template(host: &Host) -> &Path {
    &host.firmware.vars.path
}

pub fn vars_file(folder: &Path, host: &Host) -> PathBuf {
    folder.join(format!("vars.{}", host.firmware.vars.format))
}
