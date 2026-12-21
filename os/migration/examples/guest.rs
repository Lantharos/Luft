use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::os::unix::fs::OpenOptionsExt;
use std::process::Command;

use anyhow::{Result, ensure};
use luft_migration::{Relocation, Stage};
use uuid::Uuid;
use zeroize::Zeroizing;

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
    let mut recovery = Zeroizing::new(Vec::with_capacity(128));
    std::io::stdin().take(128).read_to_end(&mut recovery)?;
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
        let manifest = plan.prepare(&disk, &recovery)?;
        fs::write("/state/manifest.new", manifest)?;
        File::open("/state/manifest.new")?.sync_all()?;
        fs::rename("/state/manifest.new", "/state/manifest")?;
        File::open("/state")?.sync_all()?;
    }
    let mut record = fs::read("/state/manifest")?;
    ensure!(
        Command::new("umount").arg("/state").status()?.success(),
        "State busy"
    );
    let mut disk = OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_EXCL | libc::O_DIRECT)
        .open("/dev/vda")?;
    if has("entries") {
        let index = record.len() / 2;
        record[index] ^= 1;
        ensure!(
            Relocation::resume(&mut disk, &record, &recovery, |_| Ok(())).is_err(),
            "Accepted a modified manifest"
        );
        record[index] ^= 1;
    }
    Relocation::resume(&mut disk, &record, &recovery, |stage| match stage {
        Stage::Moving { done, total } if has("prepare") && done >= total / 2 => reset("halfway"),
        Stage::Clearing { done, total } if has("clear") && done >= total / 2 => {
            reset("clearing the front")
        }
        Stage::BackupEntries if has("entries") => reset("backup entries"),
        Stage::Backup if has("backup") => reset("backup header"),
        Stage::PrimaryEntries if has("primary") => reset("primary entries"),
        _ => Ok(()),
    })?;
    reset("completed table")
}
