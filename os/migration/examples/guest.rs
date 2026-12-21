use std::fs;
use std::path::Path;

use anyhow::{Result, ensure};
use luft_migration::{
    Stage,
    offline::{self, Action},
};
use uuid::Uuid;

fn reset(reason: &str) -> Result<()> {
    eprintln!("Interrupting migration at {reason}");
    std::thread::sleep(std::time::Duration::from_millis(200));
    fs::write("/proc/sysrq-trigger", "b")?;
    Ok(())
}

fn start_splash() -> Result<()> {
    let socket = "/run/sushi-ready";
    let ready = std::os::unix::net::UnixDatagram::bind(socket)?;
    ready.set_read_timeout(Some(std::time::Duration::from_secs(10)))?;
    let mut daemon = std::process::Command::new("/bin/sushid")
        .env("NOTIFY_SOCKET", socket)
        .spawn()?;
    let mut data = [0; 32];
    let length = ready.recv(&mut data)?;
    ensure!(
        &data[..length] == b"READY=1" && daemon.try_wait()?.is_none(),
        "Splash did not start"
    );
    Ok(())
}

fn main() -> Result<()> {
    let args = fs::read_to_string("/proc/cmdline")?;
    let has = |name| args.split_whitespace().any(|arg| arg == name);
    ensure!(has("luft.migration-vm"), "Only for the migration VM");
    if has("firmware") && std::env::args().nth(1).as_deref() == Some("splash") {
        return start_splash();
    }
    let action = if has("journal") || has("firmware") {
        Action::Begin {
            deployment_sha256: if Path::new("/run/deployment-digest").exists() {
                Some(offline::parse_digest(
                    fs::read_to_string("/run/deployment-digest")?.trim(),
                )?)
            } else {
                None
            },
            partition: "/dev/vda2".into(),
            uuid: Uuid::parse_str(fs::read_to_string("/run/machine-id")?.trim())?,
            space_mib: if Path::new("/deployment").exists() {
                8192
            } else {
                64
            },
        }
    } else {
        Action::Resume
    };
    luft_migration::run(Path::new("/dev/vda1"), action, |stage| match stage {
        Stage::Prepared { .. } if has("journal") => reset("journal"),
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
