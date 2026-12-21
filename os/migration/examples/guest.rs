use std::fs::{self, File, OpenOptions};
use std::os::unix::fs::OpenOptionsExt;
use std::process::Command;

use anyhow::{Context, Result, ensure};
use luft_migration::{Relocation, Stage};
use uuid::Uuid;

fn reset(reason: &str) -> Result<()> {
    eprintln!("Interrupting migration at {reason}");
    std::thread::sleep(std::time::Duration::from_millis(200));
    fs::write("/proc/sysrq-trigger", "b")?;
    Ok(())
}

fn main() -> Result<()> {
    let args = fs::read_to_string("/proc/cmdline")?;
    let has = |name| args.split_whitespace().any(|arg| arg == name);
    ensure!(has("luft.migration-vm"), "Only for the migration VM");
    if has("prepare") {
        let mut disk = OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_DIRECT)
            .open("/dev/vda")?;
        let sector = fs::read_to_string("/sys/class/block/vda/queue/logical_block_size")?
            .trim()
            .parse()?;
        let system = Uuid::parse_str(fs::read_to_string("/state/system-id")?.trim())?;
        let state = Uuid::parse_str(fs::read_to_string("/proc/sys/kernel/random/uuid")?.trim())?;
        let plan = Relocation::snapshot(&mut disk, sector, system, state, 64 << 20)?;
        let (hashes, root) = plan.prepare(&disk)?;
        for (name, bytes) in [
            ("plan", plan.record()),
            ("manifest", hashes.as_slice()),
            ("root", root.as_slice()),
        ] {
            let path = format!("/state/{name}");
            fs::write(&path, bytes)?;
            File::open(path)?.sync_all()?;
        }
        File::open("/state")?.sync_all()?;
    }
    let record = fs::read("/state/plan")?;
    let hashes = fs::read("/state/manifest")?;
    let id = fs::read("/state/root")?
        .as_slice()
        .try_into()
        .context("Damaged manifest fingerprint")?;
    ensure!(
        Command::new("umount").arg("/state").status()?.success(),
        "State busy"
    );
    let mut disk = OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_EXCL | libc::O_DIRECT)
        .open("/dev/vda")?;
    let plan = Relocation::load(&mut disk, &record)?;
    plan.resume(&disk, &hashes, id, |stage| match stage {
        Stage::Moving { done, total } if has("prepare") && done >= total / 2 => reset("halfway"),
        Stage::BackupEntries if has("entries") => reset("backup entries"),
        Stage::Backup if has("backup") => reset("backup header"),
        Stage::PrimaryEntries if has("primary") => reset("primary entries"),
        _ => Ok(()),
    })?;
    reset("completed table")
}
