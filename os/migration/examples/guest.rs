use std::fs::{self, File, OpenOptions};
use std::io::{Seek, SeekFrom};
use std::os::unix::fs::OpenOptionsExt;

use anyhow::{Context, Result, ensure};
use luft_migration::Relocation;

fn main() -> Result<()> {
    ensure!(
        fs::read_to_string("/proc/cmdline")?
            .split_whitespace()
            .any(|arg| arg == "luft.migration-vm"),
        "Only for the migration VM"
    );
    let mut disk = OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_EXCL | libc::O_DIRECT)
        .open("/dev/vda2")?;
    let plan = Relocation::new(disk.seek(SeekFrom::End(0))?, 64 << 20)?;
    let layout = plan.split_gpt(&fs::read_to_string("/state/before")?, "/dev/vda2")?;
    let path = "/state/manifest";
    let root = "/state/root";
    let first = !fs::exists(root)?;
    if first {
        let id = plan.prepare(&disk, &File::create_new(path)?)?;
        fs::write(root, id)?;
        File::open(root)?.sync_all()?;
        File::open("/state")?.sync_all()?;
    }
    let id = fs::read(root)?
        .as_slice()
        .try_into()
        .context("Damaged manifest fingerprint")?;
    plan.resume(&disk, &File::open(path)?, id, |done, total| {
        if first && done >= total / 2 {
            eprintln!("Interrupting migration at {done}/{total}");
            std::thread::sleep(std::time::Duration::from_millis(200));
            fs::write("/proc/sysrq-trigger", "b")?;
        }
        Ok(())
    })?;
    fs::write("/run/layout", layout)?;
    Ok(())
}
