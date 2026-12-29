use std::io;
use std::path::Path;
use std::process::{Command, Stdio};

use super::systemctl;

const ROOT: &str = "/dev/gpt-auto-root";
const BLOCKS: &str = "/sys/class/block";
const SWAP_SERVICE: &str = "luft-swap.service";
const SWAP_FILES: &str = "/var/swap";
const KEYLESS: [&str; 2] = ["CRYPT-VERITY-", "CRYPT-INTEGRITY-"];

struct Unlocked {
    device: String,
    partitions: Vec<String>,
}

fn names_in(folder: String) -> Vec<String> {
    std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect()
}

fn holds_a_key(device: &str) -> bool {
    std::fs::read_to_string(format!("{BLOCKS}/{device}/dm/uuid")).is_ok_and(|uuid| {
        uuid.starts_with("CRYPT-") && !KEYLESS.iter().any(|keyless| uuid.starts_with(keyless))
    })
}

fn partitions_under(device: &str) -> Vec<String> {
    names_in(format!("{BLOCKS}/{device}/slaves"))
        .into_iter()
        .flat_map(|below| {
            if below.starts_with("dm-") {
                partitions_under(&below)
            } else {
                vec![below]
            }
        })
        .collect()
}

fn succeeds(program: &str, arguments: &[&str]) -> bool {
    Command::new(program)
        .args(arguments)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

impl Unlocked {
    fn all() -> Vec<Self> {
        names_in(BLOCKS.to_owned())
            .into_iter()
            .filter(|device| holds_a_key(device))
            .map(|device| Self {
                partitions: partitions_under(&device),
                device,
            })
            .collect()
    }

    fn lost_its_disk(&self) -> bool {
        self.partitions.is_empty()
            || self
                .partitions
                .iter()
                .any(|partition| !Path::new(BLOCKS).join(partition).exists())
    }

    fn name(&self) -> io::Result<String> {
        let name = std::fs::read_to_string(format!("{BLOCKS}/{}/dm/name", self.device))?;
        Ok(name.trim_end().to_owned())
    }

    fn forget_key(&self) -> bool {
        let Ok(name) = self.name() else {
            return false;
        };
        let forgotten = succeeds("dmsetup", &["wipe_table", "--nolockfs", &name]);
        succeeds("dmsetup", &["remove", &name]);
        forgotten
    }

    fn close(&self) -> io::Result<()> {
        let name = self.name()?;
        succeeds("umount", &["--all-targets", &format!("/dev/mapper/{name}")]);
        if succeeds("dmsetup", &["remove", "--retry", &name]) {
            Ok(())
        } else {
            Err(io::Error::other(format!("{name} is still in use")))
        }
    }
}

pub fn forget_keys_of_lost_disks() -> bool {
    Unlocked::all()
        .iter()
        .filter(|unlocked| unlocked.lost_its_disk() && !unlocked.forget_key())
        .count()
        == 0
}

pub fn stop_writing() {
    systemctl(&["stop", SWAP_SERVICE]);
    for file in names_in(SWAP_FILES.to_owned()) {
        succeeds("swapoff", &[&format!("{SWAP_FILES}/{file}")]);
    }
    succeeds("journalctl", &["--relinquish-var"]);
}

pub fn close_unlocked() -> io::Result<()> {
    Unlocked::all().iter().try_for_each(Unlocked::close)
}

pub fn root_is_known() -> bool {
    Path::new(ROOT).exists()
}
