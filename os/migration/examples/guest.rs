use std::fs;
use std::path::Path;

use anyhow::{Result, ensure};
use luft_migration::{
    Stage,
    offline::{self, Source},
};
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
    let source = if has("journal") || has("firmware") {
        Some(Source {
            partition: "/dev/vda2".into(),
            uuid: Uuid::parse_str(fs::read_to_string("/run/machine-id")?.trim())?,
            space_mib: 64,
        })
    } else {
        None
    };
    offline::run(Path::new("/dev/vda1"), source, |stage| match stage {
        Stage::Prepared if has("journal") => reset("journal"),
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
