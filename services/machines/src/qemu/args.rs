//! The QEMU command line of a machine: KVM with the host's processor on q35
//! and UEFI, virtio everywhere a guest has drivers for it, memory QEMU can
//! share, and a display other programs reach over D-Bus as peers.

use std::path::{Path, PathBuf};

use luft_machines::guest::{READY_PORT, TOKEN};
use luft_machines::types::{Graphics, Kind, Memory as Limit};
use serde_json::json;

use crate::config::Config;
use crate::host::{Firmware, Host};

pub const SCREEN_WIDTH: u32 = 1920;
pub const SCREEN_HEIGHT: u32 = 1080;
const VENUS_MEMORY: &str = "4G";
/// Hyper-V's enlightenments: Windows asks the hypervisor instead of
/// spinning, polling timers or flushing every processor itself.
const ENLIGHTENMENTS: &str = "hv-relaxed=on,hv-vapic=on,hv-spinlocks=0x1fff,hv-vpindex=on,\
hv-runtime=on,hv-synic=on,hv-stimer=on,hv-stimer-direct=on,hv-frequencies=on,hv-reset=on,\
hv-tlbflush=on,hv-ipi=on,hv-time=on,hv-xmm-input=on";
pub const GUEST_AGENT_PORT: &str = "org.qemu.guest_agent.0";
pub const BALLOON: &str = "/machine/peripheral/balloon";
/// The memory Windows machines share with this computer for seamless
/// windows, a file in the machine's runtime folder. Pages only take space
/// once windows draw into them.
pub const SHARED_MEMORY: &str = "seamless.shm";
const SHARED_MEMORY_SIZE: &str = "512M";
/// What Windows starts with; hv-balloon adds the rest as it needs it, so
/// Windows never zeroes memory it wasn't given.
const WINDOWS_START_MB: u32 = 4096;
/// Windows Setup gets what Windows 11 asks a computer to have, and more.
const WINDOWS_INSTALL_MB: u32 = 8192;
/// hv-balloon places the memory it adds at a 32 GiB boundary, so the guest's
/// address space needs that much room beyond it.
const HOT_ADD_ALIGNMENT_MB: u32 = 32 * 1024;

/// Where a machine's memory comes from.
pub enum Memory<'a> {
    /// Fresh memory QEMU can share with the processes that serve its devices.
    Shared,
    /// A template's memory, mapped privately: the machine starts with what
    /// the template had running, shares every page it doesn't change with
    /// the machines started from it, and gives back what it frees by
    /// dropping its own copies.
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
    /// The disc Windows installs its drivers and answers from, while it installs.
    pub medium: Option<&'a Path>,
    /// Whether reserved memory comes from the kernel's huge pages.
    pub huge_pages: bool,
}

/// The host's processor. Windows also gets Hyper-V's enlightenments, an
/// invariant time stamp counter at the host's rate, so sleeping and waking
/// keep it, and hardware interrupt virtualization where KVM has it.
fn cpu(kind: Kind, host: &Host) -> String {
    let mut cpu = "host,migratable=on".to_owned();
    if kind == Kind::Windows {
        cpu.push(',');
        cpu.push_str(ENLIGHTENMENTS);
        if let Some(khz) = host.tsc_khz {
            cpu.push_str(&format!(
                ",invtsc=on,tsc-frequency={}",
                u64::from(khz) * 1000
            ));
        }
        if host.apic_virtualization {
            cpu.push_str(",hv-avic=on");
        }
    }
    cpu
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

fn reserved(launch: &Launch) -> bool {
    matches!(launch.config.limits.memory, Limit::Reserved { .. })
}

/// How much of a machine's memory it starts with, and how much hv-balloon
/// can add later.
fn split(launch: &Launch) -> (u32, u32) {
    let total = launch.config.memory_mb(launch.host);
    if launch.config.kind != Kind::Windows || reserved(launch) {
        return (total, 0);
    }
    let start = if launch.config.installing {
        WINDOWS_INSTALL_MB
    } else {
        WINDOWS_START_MB
    }
    .min(total);
    (start, total - start)
}

fn memory(launch: &Launch, args: &mut Vec<String>) {
    let (start, more) = split(launch);
    let size = format!("{start}M");
    let backend = match launch.memory {
        Memory::Shared if reserved(launch) && launch.huge_pages => format!(
            "memory-backend-memfd,id=ram,size={size},share=on,prealloc=on,hugetlb=on,hugetlbsize=2M"
        ),
        Memory::Shared if reserved(launch) => {
            format!("memory-backend-memfd,id=ram,size={size},share=on,prealloc=on")
        }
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
    let mut sizes = size;
    if more > 0 {
        sizes.push_str(&format!(",maxmem={}M", start + more + HOT_ADD_ALIGNMENT_MB));
    }
    args.extend(["-m".to_owned(), sizes, "-object".to_owned(), backend]);
    if more > 0 {
        args.extend([
            "-object".to_owned(),
            format!("memory-backend-memfd,id=more,size={more}M,share=on"),
        ]);
    }
}

/// How memory goes back and forth: Windows through Hyper-V's dynamic
/// memory, which its own driver serves, other guests through a virtio
/// balloon their free pages are reported to. Reserved memory stays put.
fn balloon(launch: &Launch, args: &mut Vec<String>) {
    if reserved(launch) {
        return;
    }
    if launch.config.kind == Kind::Windows {
        let mut device = "hv-balloon,id=balloon,status-report=on".to_owned();
        if split(launch).1 > 0 {
            device.push_str(",memdev=more");
        }
        args.extend([
            "-device".to_owned(),
            "vmbus-bridge".to_owned(),
            "-device".to_owned(),
            device,
        ]);
    } else {
        args.extend([
            "-device".to_owned(),
            "virtio-balloon-pci,id=balloon,free-page-reporting=on,deflate-on-oom=on".to_owned(),
        ]);
    }
}

fn display(launch: &Launch, args: &mut Vec<String>) {
    let size = format!("xres={SCREEN_WIDTH},yres={SCREEN_HEIGHT}");
    let gpu = match launch.config.graphics {
        Graphics::Accelerated => {
            format!("virtio-vga-gl,blob=on,hostmem={VENUS_MEMORY},venus=on,edid=on,{size}")
        }
        Graphics::Standard => format!("virtio-vga,edid=on,{size}"),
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

/// How the machine proves to its guest agent that the service is asking:
/// through the firmware configuration on Luft, which Linux reads each time,
/// and among SMBIOS strings on Windows, which reads them once as it starts.
fn token(launch: &Launch, args: &mut Vec<String>) {
    let run = launch.run;
    if launch.config.kind == Kind::Windows {
        args.extend([
            "-smbios".to_owned(),
            format!("type=11,path={}", path(&run.join("oem"))),
        ]);
    } else {
        args.extend([
            "-fw_cfg".to_owned(),
            format!("name={TOKEN},file={}", path(&run.join("token"))),
        ]);
    }
}

/// Windows' discs while it installs: its own, which it starts from, and
/// the one with its answers and drivers.
fn discs(launch: &Launch, args: &mut Vec<String>) {
    if let Some(disc) = &launch.config.disc {
        args.extend([
            "-blockdev".to_owned(),
            blockdev("disc", Path::new(disc), "raw", Keep::Throwaway, true),
            "-device".to_owned(),
            "ide-cd,drive=disc,bus=ide.0,bootindex=1".to_owned(),
        ]);
    }
    if let Some(medium) = launch.medium {
        args.extend([
            "-blockdev".to_owned(),
            blockdev("medium", medium, "raw", Keep::Throwaway, true),
            "-device".to_owned(),
            "ide-cd,drive=medium,bus=ide.1".to_owned(),
        ]);
    }
}

/// Every Windows machine has it, seamless or not, so it wakes from sleep
/// with the same devices whichever way the setting was when it slept.
fn shared_memory(launch: &Launch, args: &mut Vec<String>) {
    if launch.config.kind != Kind::Windows {
        return;
    }
    args.extend([
        "-object".to_owned(),
        format!(
            "memory-backend-file,id=seamless,size={SHARED_MEMORY_SIZE},mem-path={},share=on",
            path(&launch.run.join(SHARED_MEMORY))
        ),
        "-device".to_owned(),
        "ivshmem-plain,memdev=seamless".to_owned(),
    ]);
}

fn guest_agent(launch: &Launch, args: &mut Vec<String>) {
    if launch.config.kind != Kind::Windows {
        return;
    }
    args.extend([
        "-chardev".to_owned(),
        format!(
            "socket,id=qga,path={},server=on,wait=off",
            path(&launch.run.join("qga.sock"))
        ),
        "-device".to_owned(),
        format!("virtserialport,chardev=qga,name={GUEST_AGENT_PORT}"),
    ]);
}

/// The computer's processors, as cores of one socket, since Windows
/// licenses count sockets. Idle ones cost nothing; how much time they get
/// together is up to the machine's scope.
fn topology(kind: Kind, host: &Host) -> String {
    let processors = if kind == Kind::Windows {
        host.cores
    } else {
        host.processors
    };
    format!("cpus={processors},sockets=1,cores={processors},threads=1")
}

pub fn qemu(launch: &Launch) -> Vec<String> {
    let config = launch.config;
    let windows = config.kind == Kind::Windows;
    let firmware = firmware(launch);
    let run = launch.run;
    let mut machine = "q35,accel=kvm,memory-backend=ram,vmport=off".to_owned();
    if windows {
        machine.push_str(",smm=on,hpet=off");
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
        cpu(config.kind, launch.host),
        "-smp".to_owned(),
        topology(config.kind, launch.host),
    ]);
    memory(launch, &mut args);
    if windows {
        args.extend([
            "-global".to_owned(),
            "driver=cfi.pflash01,property=secure,value=on".to_owned(),
            "-global".to_owned(),
            "kvm-pit.lost_tick_policy=discard".to_owned(),
            "-global".to_owned(),
            "ICH9-LPC.disable_s3=1".to_owned(),
            "-global".to_owned(),
            "ICH9-LPC.disable_s4=1".to_owned(),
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
        "virtio-blk-pci,iothread=io,num-queues=4,drive=disk,bootindex=0".to_owned(),
    ]);
    discs(launch, &mut args);
    display(launch, &mut args);
    args.extend([
        "-device".to_owned(),
        "qemu-xhci,id=usb".to_owned(),
        "-device".to_owned(),
        "virtio-keyboard-pci".to_owned(),
        "-device".to_owned(),
        "virtio-tablet-pci".to_owned(),
        "-netdev".to_owned(),
        "user,id=net".to_owned(),
        "-device".to_owned(),
        "virtio-net-pci,netdev=net".to_owned(),
        "-audiodev".to_owned(),
        "pipewire,id=audio".to_owned(),
        "-device".to_owned(),
        "ich9-intel-hda".to_owned(),
        "-device".to_owned(),
        "hda-duplex,audiodev=audio".to_owned(),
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
    ]);
    balloon(launch, &mut args);
    guest_agent(launch, &mut args);
    shared_memory(launch, &mut args);
    token(launch, &mut args);
    tpm(launch, &mut args);
    if launch.incoming {
        args.extend(["-S".to_owned(), "-incoming".to_owned(), "defer".to_owned()]);
    }
    args
}

/// The firmware settings a machine starts with. Windows with accelerated
/// graphics starts with Secure Boot off, since its graphics driver is
/// test-signed.
pub fn vars_template<'a>(host: &'a Host, config: &Config) -> &'a Path {
    if config.kind == Kind::Windows && config.graphics == Graphics::Accelerated {
        &host.unenforced_vars.path
    } else {
        &host.firmware.vars.path
    }
}

pub fn vars_file(folder: &Path, host: &Host) -> PathBuf {
    folder.join(format!("vars.{}", host.firmware.vars.format))
}
