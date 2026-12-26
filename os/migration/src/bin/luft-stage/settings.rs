use std::fs;
use std::path::Path;
use std::process::Command;

use anyhow::{Result, ensure};

use super::people::Person;

pub(super) const FILES: [&str; 14] = [
    "X11/xorg.conf.d/00-keyboard.conf",
    "adjtime",
    "cups/classes.conf",
    "cups/lpoptions",
    "cups/ppd",
    "cups/printers.conf",
    "hostname",
    "hosts",
    "locale.conf",
    "localtime",
    "luft/policy.d",
    "machine-id",
    "machine-info",
    "vconsole.conf",
];
/// What services keep in `/var/lib` for the whole computer. Security keys and smart cards aren't
/// here, because each has to be added to the encrypted home it opens.
const STATE: [&str; 10] = [
    "AccountsService",
    "locksmith",
    "luft-organization",
    "luft/extensions",
    "luft/sandboxed-extensions",
    "luft/unreviewed-extensions",
    "portguard",
    "remoted",
    "shield",
    "updater/schedule.json",
];
const DRIVES: [&str; 4] = ["/mnt/", "/media/", "/run/media/", "/var/mnt/"];

/// One at a time, because cp stops replacing files once it had to create a folder.
fn copy<'a>(from: &Path, to: &Path, names: impl IntoIterator<Item = &'a str>) -> Result<()> {
    for name in names {
        if from.join(name).symlink_metadata().is_err() {
            continue;
        }
        ensure!(
            Command::new("/usr/bin/cp")
                .args(["-a", "--parents", "--remove-destination", "-t"])
                .arg(to)
                .arg("--")
                .arg(name)
                .current_dir(from)
                .status()?
                .success(),
            "Could not copy the computer's settings"
        );
    }
    Ok(())
}

/// Printers whose address doesn't hold a password, which the public system partition would show to
/// anyone who has the drive.
fn printers(contents: &str) -> String {
    let mut kept = String::new();
    let mut section = String::new();
    let mut secret = false;
    for line in contents.split_inclusive('\n') {
        section.push_str(line);
        if let Some(address) = line.trim().strip_prefix("DeviceURI ") {
            secret = address
                .split_once("://")
                .is_some_and(|(_, rest)| rest.split('/').next().is_some_and(|at| at.contains('@')));
        }
        let ends = line.starts_with("</");
        if ends || !section.starts_with('<') {
            if secret {
                println!("Left out a printer with a password in its address");
            } else {
                kept.push_str(&section);
            }
            section.clear();
            secret = false;
        }
    }
    kept
}

/// The drives that are mounted at startup next to the system's own. The computer starts without
/// one that is missing or still needs its key.
fn drives(contents: &str) -> String {
    let mut kept = String::new();
    for line in contents.lines() {
        let mut fields = line.split_whitespace();
        let (Some(source), Some(folder)) = (fields.next(), fields.next()) else {
            continue;
        };
        if source.starts_with('#') || !DRIVES.iter().any(|root| folder.starts_with(root)) {
            continue;
        }
        let kind = fields.next().unwrap_or("auto");
        let options = fields.next().unwrap_or("defaults");
        if source.starts_with("/dev/mapper/") || options.contains("pass") {
            println!("Left out {folder}, which needs a key or password");
            continue;
        }
        let optional = if options.split(',').any(|option| option == "nofail") {
            ""
        } else {
            ",nofail"
        };
        let order = fields.collect::<Vec<_>>().join(" ");
        kept.push_str(format!("{source} {folder} {kind} {options}{optional} {order}").trim_end());
        kept.push('\n');
    }
    kept
}

fn subordinate(contents: &str, people: &[Person]) -> String {
    contents
        .lines()
        .filter(|line| {
            let owner = line.split(':').next();
            people
                .iter()
                .any(|person| owner == Some(&person.name) || owner == Some(&person.uid.to_string()))
        })
        .map(|line| format!("{line}\n"))
        .collect()
}

/// Brings along what services remember, between two `/var/lib` folders.
pub(super) fn carry_state(from: &Path, to: &Path) -> Result<()> {
    copy(from, to, STATE)
}

/// Brings along what makes the computer the same one after the upgrade.
pub(super) fn carry(from: &Path, to: &Path, people: &[Person]) -> Result<()> {
    copy(from, to, FILES)?;
    let read = |folder: &Path, name: &str| -> Result<String> {
        let path = folder.join(name);
        Ok(if path.try_exists()? {
            fs::read_to_string(path)?
        } else {
            String::new()
        })
    };
    let listed = read(to, "cups/printers.conf")?;
    if !listed.is_empty() {
        fs::write(to.join("cups/printers.conf"), printers(&listed))?;
    }
    let extra = drives(&read(from, "fstab")?);
    if !extra.is_empty() {
        let own = read(to, "fstab")?;
        copy(from, to, ["fstab"])?;
        fs::write(to.join("fstab"), own + &extra)?;
    }
    for name in ["subuid", "subgid"] {
        let rows = subordinate(&read(from, name)?, people);
        if !rows.is_empty() {
            copy(from, to, [name])?;
            fs::write(to.join(name), rows)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_replace_the_ones_a_new_system_starts_with() {
        let [old, new] = [(); 2].map(|()| tempfile::tempdir().unwrap());
        fs::create_dir_all(old.path().join("cups/ppd")).unwrap();
        fs::write(old.path().join("cups/ppd/office.ppd"), "ppd").unwrap();
        fs::write(old.path().join("machine-id"), "known").unwrap();
        fs::write(new.path().join("machine-id"), "").unwrap();
        copy(old.path(), new.path(), FILES).unwrap();
        assert!(new.path().join("cups/ppd/office.ppd").exists());
        assert_eq!(
            fs::read_to_string(new.path().join("machine-id")).unwrap(),
            "known"
        );
    }

    #[test]
    fn printers_with_passwords_stay_out_of_the_public_system() {
        let open = "<DefaultPrinter Canon>\nDeviceURI ipps://canon.local:631/ipp/print?a=b@c\n</DefaultPrinter>\n";
        let locked = "<Printer Office>\nDeviceURI smb://mira:secret@server/office\n</Printer>\n";
        assert_eq!(
            printers(&format!("# CUPS\n{locked}{open}")),
            format!("# CUPS\n{open}")
        );
    }

    #[test]
    fn only_other_drives_are_mounted_again() {
        let rows = "# comment /mnt/old\nUUID=2 / btrfs defaults 0 0\nUUID=3 /boot vfat ro 0 2\n\
             UUID=1 /mnt/photos btrfs defaults,nofail 0 0\nUUID=4\t/mnt/films ext4 ro 0 2\n\
             //server/files /mnt/files cifs user=mira,password=secret 0 0\n\
             /dev/mapper/vault /mnt/vault ext4 defaults 0 2\n";
        assert_eq!(
            drives(rows),
            "UUID=1 /mnt/photos btrfs defaults,nofail 0 0\nUUID=4 /mnt/films ext4 ro,nofail 0 2\n"
        );
    }
}
