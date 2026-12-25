use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_storage::holds_drives;

use super::configuration::set_aside;
use crate::paths;

const TYPES: &[&str] = &[
    "bind", "devtmpfs", "none", "overlay", "proc", "swap", "sysfs", "tmpfs",
];
const OPTIONS: &[&str] = &["bind", "rbind", "move", "remount"];
const PREFIXES: &[&str] = &["x-initrd.", "lowerdir=", "upperdir=", "workdir="];
const SEPARATORS: [char; 2] = [' ', '\t'];

fn decoded(field: &str) -> Option<String> {
    let mut bytes = Vec::with_capacity(field.len());
    let mut rest = field.as_bytes();
    while let [byte, after @ ..] = rest {
        if let [
            b'\\',
            a @ b'0'..=b'3',
            b @ b'0'..=b'7',
            c @ b'0'..=b'7',
            after @ ..,
        ] = rest
        {
            bytes.push((a - b'0') << 6 | (b - b'0') << 3 | (c - b'0'));
            rest = after;
        } else {
            bytes.push(*byte);
            rest = after;
        }
    }
    String::from_utf8(bytes).ok()
}

fn linked(folder: &Path, system: &Path) -> bool {
    let real = match folder.strip_prefix("/mnt") {
        Ok(inside) => Path::new("/var/mnt").join(inside),
        Err(_) => folder.to_owned(),
    };
    real.ancestors()
        .filter_map(|folder| folder.strip_prefix("/").ok())
        .any(|folder| system.join(folder).is_symlink())
}

fn allowed(line: &str, system: &Path) -> bool {
    if line.contains(|letter: char| letter.is_whitespace() && !SEPARATORS.contains(&letter)) {
        return false;
    }
    let fields: Option<Vec<String>> = line
        .split(SEPARATORS)
        .filter(|field| !field.is_empty())
        .map(decoded)
        .collect();
    let Some([_, folder, kind, rest @ ..]) = fields.as_deref() else {
        return false;
    };
    let folder = PathBuf::from(folder);
    holds_drives(&folder)
        && !linked(&folder, system)
        && !TYPES.contains(&kind.as_str())
        && !kind.starts_with("fuse")
        && !rest.first().is_some_and(|options| {
            options.split(',').any(|option| {
                OPTIONS.contains(&option)
                    || PREFIXES.iter().any(|prefix| option.starts_with(prefix))
            })
        })
}

fn corrected(table: &[u8], allowed: impl Fn(&str) -> bool) -> Option<Vec<u8>> {
    let mut kept = Vec::with_capacity(table.len());
    let mut changed = false;
    for line in table.split_inclusive(|byte| *byte == b'\n') {
        let text = str::from_utf8(line).map(|line| line.trim_matches([' ', '\t', '\n']));
        if !text.is_ok_and(|line| line.is_empty() || line.starts_with('#') || allowed(line)) {
            eprintln!(
                "Left out of /etc/fstab: {}",
                String::from_utf8_lossy(line).trim()
            );
            kept.extend_from_slice(b"# ");
            changed = true;
        }
        kept.extend_from_slice(line);
    }
    changed.then_some(kept)
}

pub(super) fn correct(path: &Path) -> Result<()> {
    let Ok(info) = path.symlink_metadata() else {
        return Ok(());
    };
    if !info.is_file() {
        return set_aside(path);
    }
    let table = fs::read(path)?;
    if let Some(table) = corrected(&table, |line| allowed(line, Path::new("/sysroot"))) {
        paths::rewrite(path, &table)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::symlink;

    use super::*;

    #[test]
    fn lines_that_reach_into_the_system_become_comments() {
        let system = tempfile::tempdir().unwrap();
        fs::create_dir_all(system.path().join("var/mnt")).unwrap();
        symlink("/usr/bin", system.path().join("var/mnt/away")).unwrap();
        let correct = |table: &str| {
            corrected(table.as_bytes(), |line| allowed(line, system.path()))
                .map(|table| String::from_utf8(table).unwrap())
        };
        for fine in [
            "",
            "# UUID=1 /usr ext4 defaults 0 0\n\n",
            "UUID=1 /mnt/data auto nofail,x-mount.mkdir 0 0\n",
            "UUID=1\t/var/mnt/My\\040Data ext4",
            "//nas/share /media/nas cifs username=OFFICE\\me 0 0\n",
        ] {
            assert_eq!(correct(fine), None, "{fine}");
        }
        for refused in [
            "UUID=1 none swap sw 0 0",
            "UUID=1 /home/me/drive ext4 defaults 0 0",
            "UUID=1 /mnt/\\056\\056/etc ext4 defaults 0 0",
            "UUID=1 /mnt/away ext4 defaults 0 0",
            "UUID=1 /var/mnt/away/more ext4 defaults 0 0",
            "/etc/pam.d /mnt/data auto move 0 0",
            "/mnt/run.sh /mnt/data fuse3.bash defaults 0 0",
            "UUID=1 /mnt/data ext4 ro,x-initrd.mount 0 0",
            "UUID=1 /mnt/data",
            "/evil\u{2003}/mnt/data\u{2003}ext4 /etc ext4 defaults",
            "\u{a0}# /etc ext4 defaults",
        ] {
            assert_eq!(correct(refused), Some(format!("# {refused}")), "{refused}");
        }
        assert_eq!(
            correct("UUID=1 /mnt/a ext4\ntmpfs /tmp tmpfs\nUUID=2 /mnt/b ext4\n").unwrap(),
            "UUID=1 /mnt/a ext4\n# tmpfs /tmp tmpfs\nUUID=2 /mnt/b ext4\n"
        );
    }
}
