use std::fs::{self, File};
use std::io::{self, BufWriter, Read};
use std::path::{Path, PathBuf};

use luft_i18n::t;
use ureq::Agent;

use super::download::{Download, Hashing, file_name, format_checksum, parse_checksum};
use crate::L10N;

const CHECKSUM: &str = ".sha256";
const PARTIAL: &str = ".part";
const WRITE_BUFFER: usize = 1 << 20;

#[cfg(target_os = "linux")]
pub(super) fn folder() -> io::Result<PathBuf> {
    let cache = std::env::var_os("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| Path::new(&home).join(".cache")))
        .ok_or_else(|| io::Error::other(t!(L10N, "live-no-home-folder")))?;
    Ok(cache.join("luft-meet"))
}

#[cfg(windows)]
pub(super) fn folder() -> io::Result<PathBuf> {
    let local = std::env::var_os("LOCALAPPDATA")
        .ok_or_else(|| io::Error::other(t!(L10N, "live-no-app-data-folder")))?;
    Ok(Path::new(&local).join(r"Lantharos\Meet Luft\Downloads"))
}

fn beside(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

pub fn kept_at(folder: &Path, url: &str, checksum: &[u8; 32]) -> Option<PathBuf> {
    let path = folder.join(file_name(url));
    let recorded = fs::read_to_string(beside(&path, CHECKSUM)).ok()?;
    (parse_checksum(&recorded).as_ref() == Some(checksum) && path.is_file()).then_some(path)
}

pub fn kept(url: &str, checksum: &[u8; 32]) -> Option<PathBuf> {
    kept_at(&folder().ok()?, url, checksum)
}

pub fn forget(path: &Path) -> io::Result<()> {
    for file in [path.to_owned(), beside(path, CHECKSUM)] {
        match fs::remove_file(file) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
            _ => {}
        }
    }
    Ok(())
}

pub fn keep(
    agent: &Agent,
    url: &str,
    checksum: &[u8; 32],
    progress: impl FnMut(u64, u64),
) -> io::Result<PathBuf> {
    let folder = folder()?;
    if let Some(path) = kept_at(&folder, url, checksum) {
        return Ok(path);
    }
    fs::create_dir_all(&folder)?;
    let path = folder.join(file_name(url));
    forget(&path)?;
    let partial = beside(&path, &format!(".{}{PARTIAL}", format_checksum(checksum)));
    forget_other_partials(&folder, &partial)?;
    fetch(agent, url, checksum, &partial, progress)?;
    fs::rename(&partial, &path)?;
    fs::write(
        beside(&path, CHECKSUM),
        format!("{}  {}\n", format_checksum(checksum), file_name(url)),
    )?;
    Ok(path)
}

fn forget_other_partials(folder: &Path, current: &Path) -> io::Result<()> {
    for entry in fs::read_dir(folder)? {
        let path = entry?.path();
        if path != current && path.to_string_lossy().ends_with(PARTIAL) {
            fs::remove_file(path)?;
        }
    }
    Ok(())
}

/// Downloads into `partial`, after what an earlier try left there.
fn fetch(
    agent: &Agent,
    url: &str,
    checksum: &[u8; 32],
    partial: &Path,
    mut progress: impl FnMut(u64, u64),
) -> io::Result<()> {
    let held = fs::metadata(partial).map_or(0, |metadata| metadata.len());
    let download = Download::open_from(agent, url, held)?;
    let (position, total) = (download.position(), download.total);
    let file = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(partial)?;
    file.set_len(position)?;
    let mut hashing = Hashing::new((&file).take(position), |read| {
        progress(read, total);
        Ok(())
    });
    io::copy(&mut hashing, &mut io::sink())?;
    let mut hashing = hashing.then(download);
    let mut writer = BufWriter::with_capacity(WRITE_BUFFER, &file);
    io::copy(&mut hashing, &mut writer)?;
    writer
        .into_inner()
        .map_err(io::IntoInnerError::into_error)?;
    file.sync_all()?;
    if &hashing.digest() != checksum {
        fs::remove_file(partial)?;
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            t!(L10N, "live-download-damaged"),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;

    use sha2::{Digest, Sha256};

    use super::super::download;
    use super::*;

    #[test]
    fn a_download_carries_on_from_what_an_earlier_try_left() {
        let iso: Vec<u8> = (0..4096u32).map(|index| (index % 251) as u8).collect();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/luft.iso", listener.local_addr().unwrap());
        let rest = iso[1000..].to_vec();
        let server = std::thread::spawn(move || {
            let stream = listener.accept().unwrap().0;
            let mut reader = BufReader::new(&stream);
            let mut request = String::new();
            while reader.read_line(&mut request).unwrap() > 2 {}
            assert!(request.to_lowercase().contains("range: bytes=1000-"));
            let head = format!(
                "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                rest.len()
            );
            (&stream).write_all(head.as_bytes()).unwrap();
            (&stream).write_all(&rest).unwrap();
        });
        let scratch = tempfile::tempdir().unwrap();
        let partial = scratch.path().join("luft.iso.part");
        fs::write(&partial, &iso[..1000]).unwrap();
        let checksum = Sha256::digest(&iso).into();
        fetch(&download::agent(), &url, &checksum, &partial, |_, _| {}).unwrap();
        server.join().unwrap();
        assert_eq!(fs::read(&partial).unwrap(), iso);
    }

    #[test]
    fn a_kept_iso_counts_only_with_the_same_checksum() {
        let scratch = tempfile::tempdir().unwrap();
        let folder = scratch.path();
        let url = "https://get.luft.computer/nightly/luft-1.1-nightly.21.iso";
        fs::write(folder.join("luft-1.1-nightly.21.iso"), b"iso").unwrap();
        fs::write(
            folder.join("luft-1.1-nightly.21.iso.sha256"),
            format!("{}  luft-1.1-nightly.21.iso\n", "ab".repeat(32)),
        )
        .unwrap();
        let kept = kept_at(folder, url, &[0xab; 32]);
        let other = kept_at(folder, url, &[0xcd; 32]);
        assert_eq!(kept, Some(folder.join("luft-1.1-nightly.21.iso")));
        assert_eq!(other, None);
    }
}
