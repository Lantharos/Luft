use std::fs::{self, File};
use std::os::unix::fs::FileExt;
use std::path::Path;

use anyhow::{Context, Result, ensure};

const ENTRIES: &str = "loader/entries";
const PREFIX: &str = "bootc";
const DIGEST: &str = "composefs.digest=";
const HEADERS: usize = 4096;
const SECTION: usize = 40;

fn number<const N: usize>(bytes: &[u8], at: usize) -> Result<[u8; N]> {
    bytes
        .get(at..at + N)
        .and_then(|bytes| bytes.try_into().ok())
        .context("Damaged startup image")
}

/// Whether a startup image names the system with this `digest` on its command line.
fn starts(image: &Path, digest: &str) -> Result<bool> {
    let file = File::open(image)?;
    let mut headers = [0; HEADERS];
    file.read_exact_at(&mut headers, 0)?;
    let long = |at| Ok::<_, anyhow::Error>(u32::from_le_bytes(number(&headers, at)?));
    let short = |at| Ok::<_, anyhow::Error>(usize::from(u16::from_le_bytes(number(&headers, at)?)));
    let pe = long(0x3c)? as usize;
    let table = pe + 24 + short(pe + 20)?;
    for index in 0..short(pe + 6)? {
        let at = table + index * SECTION;
        if &number::<8>(&headers, at)? != b".cmdline" {
            continue;
        }
        let mut line = vec![0; long(at + 8)?.min(long(at + 16)?) as usize];
        file.read_exact_at(&mut line, long(at + 20)?.into())?;
        if String::from_utf8_lossy(&line)
            .split(['\0', ' ', '\n'])
            .any(|argument| argument.strip_prefix(DIGEST) == Some(digest))
        {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Which version is running, as its startup image names it.
pub(crate) fn running() -> Result<Option<String>> {
    Ok(fs::read_to_string("/proc/cmdline")?
        .split_whitespace()
        .find_map(|argument| argument.strip_prefix(DIGEST))
        .map(str::to_owned))
}

/// Removes everything that starts another version of Luft from the partitions the computer starts
/// from. Earlier versions don't know that their drive is being moved, and would write to it.
pub(crate) fn keep_running(volumes: &[&Path]) -> Result<()> {
    let digest = running()?.context("Cannot tell which version is running")?;
    let mut found = false;
    let mut earlier = Vec::new();
    for volume in volumes {
        let entries = volume.join(ENTRIES);
        if !entries.try_exists()? {
            continue;
        }
        for entry in fs::read_dir(entries)? {
            let path = entry?.path();
            let ours = path
                .file_name()
                .is_some_and(|name| name.to_string_lossy().starts_with(PREFIX));
            if !ours || path.extension().is_none_or(|kind| kind != "conf") {
                continue;
            }
            let image = volume.join(image_of(&path)?);
            if image.try_exists()? && starts(&image, &digest)? {
                found = true;
            } else {
                earlier.push((path, image));
            }
        }
    }
    ensure!(found, "The running version has no boot entry");
    for (entry, image) in &earlier {
        fs::remove_file(entry)?;
        println!("Removed {}", entry.display());
        if image.try_exists()? {
            fs::remove_file(image)?;
        }
    }
    if !earlier.is_empty() {
        for volume in volumes {
            rustix::fs::syncfs(File::open(volume)?)?;
        }
    }
    Ok(())
}

fn image_of(entry: &Path) -> Result<String> {
    fs::read_to_string(entry)?
        .lines()
        .find_map(|line| {
            let (key, value) = line.trim().split_once(char::is_whitespace)?;
            matches!(key, "uki" | "efi").then(|| value.trim().trim_start_matches('/').to_owned())
        })
        .with_context(|| format!("{} starts nothing", entry.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn image(lines: &[&str]) -> Vec<u8> {
        let mut bytes = vec![0; HEADERS];
        bytes[0x3c] = 0x80;
        bytes[0x86] = lines.len() as u8;
        for (index, line) in lines.iter().enumerate() {
            let at = 0x98 + index * SECTION;
            let start = bytes.len() as u32;
            bytes[at..at + 8].copy_from_slice(b".cmdline");
            bytes[at + 8..at + 12].copy_from_slice(&(line.len() as u32).to_le_bytes());
            bytes[at + 16..at + 20].copy_from_slice(&512u32.to_le_bytes());
            bytes[at + 20..at + 24].copy_from_slice(&start.to_le_bytes());
            bytes.extend_from_slice(line.as_bytes());
            bytes.resize(start as usize + 512, 0);
        }
        bytes
    }

    #[test]
    fn finds_the_system_an_image_starts() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("luft.efi");
        fs::write(
            &path,
            image(&["rw quiet composefs.digest=v1:ab", "composefs.digest=v1:cd"]),
        )
        .unwrap();
        assert!(starts(&path, "v1:ab").unwrap());
        assert!(starts(&path, "v1:cd").unwrap());
        assert!(!starts(&path, "v1:a").unwrap());
    }
}
