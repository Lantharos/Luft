//! Locking files in the age format, in place. A new file is written beside
//! the old one, checked to open back to the same bytes, and only then takes
//! its place, so a failure never costs the original.

use std::ffi::{OsStr, OsString};
use std::fs::{self, File, OpenOptions, Permissions};
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::iter;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use age::{Decryptor, Encryptor, Identity, Recipient, pq};
use age_core::format::Stanza;
use luft_i18n::t;
use zeroize::Zeroizing;

use super::lock::seeds;
use super::lock::{Lock, Probe, Ways};
use super::unlocking::Opener;
use crate::files::operations::Progress;
use crate::files::text::ending_at;
use crate::l10n::L10N;

pub const SUFFIX: &str = "age";
const CHUNK: usize = 64 * 1024;
const READ_BUFFER: usize = 256 * 1024;
const PRIVATE: u32 = 0o600;
const SMALL: usize = 4096;
const LONGEST_HEADER: usize = 256 * 1024;
const HEADER_END: &[u8] = b"\n--- ";
const EDITED: &str = " (edited)";

pub fn is_locked(path: &Path) -> bool {
    path.extension()
        .is_some_and(|extension| extension == SUFFIX)
}

/// A decryptor for `path`, once its header is known to be no larger than any
/// lock Rover writes, so a crafted one can't keep it parsing.
fn decryptor(path: &Path) -> Result<Decryptor<BufReader<File>>, String> {
    let damaged = || t!(L10N, "rover-encryption-damaged");
    let mut start = Vec::with_capacity(LONGEST_HEADER);
    File::open(path)
        .map_err(failed)?
        .take(LONGEST_HEADER as u64)
        .read_to_end(&mut start)
        .map_err(failed)?;
    if !start
        .windows(HEADER_END.len())
        .any(|window| window == HEADER_END)
    {
        return Err(damaged());
    }
    Decryptor::new_buffered(BufReader::new(File::open(path).map_err(failed)?))
        .map_err(|_| damaged())
}

pub fn stanzas(path: &Path) -> Result<Vec<Stanza>, String> {
    let probe = Probe::default();
    let _ = decryptor(path)?.decrypt(iter::once(&probe as &dyn Identity));
    Ok(probe.stanzas.into_inner())
}

pub fn ways(path: &Path) -> Result<Ways, String> {
    Ways::of(&stanzas(path)?).map_err(|()| t!(L10N, "rover-encryption-damaged"))
}

/// Refuses anything but a file with one name: encrypting a link or one name of
/// a file with several would leave the plaintext behind.
fn only_file(path: &Path) -> Result<u32, String> {
    use std::os::unix::fs::MetadataExt;
    let metadata = fs::symlink_metadata(path).map_err(failed)?;
    if !metadata.is_file() || metadata.nlink() > 1 {
        return Err(t!(L10N, "rover-encryption-not-plain-file"));
    }
    Ok(metadata.permissions().mode())
}

pub fn locked_name(path: &Path) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".");
    name.push(SUFFIX);
    PathBuf::from(name)
}

pub fn unlocked_name(path: &Path) -> PathBuf {
    path.with_extension("")
}

/// Locks `source` with `lock`, checking the result opens with `check`, which
/// the lock holds, before the original goes.
pub fn encrypt(
    source: &Path,
    lock: &Lock,
    check: &dyn Identity,
    progress: &Progress,
) -> Result<PathBuf, String> {
    let target = locked_name(source);
    let mode = only_file(source)?;
    let (written, temporary) = beside(&target)?;
    let plain = || File::open(source).map_err(failed);
    let sealed = plain()
        .and_then(|plain| seal(buffered(progress.counted(plain)), &[lock], written))
        .and_then(|_| opens_to(&temporary, check, progress.guarded(plain()?)));
    finish(sealed, &temporary, &target, mode, false)?;
    fs::remove_file(source).map_err(failed)?;
    Ok(target)
}

/// Turns a locked file back into a plain one beside it.
pub fn decrypt(source: &Path, opener: &Opener, progress: &Progress) -> Result<PathBuf, String> {
    let target = unlocked_name(source);
    let mode = fs::metadata(source).map_err(failed)?.permissions().mode();
    let (written, temporary) = beside(&target)?;
    let reader = open_reader(source, opener);
    let checked = reader
        .and_then(|reader| pour(buffered(progress.counted(reader)), written))
        .and_then(|()| {
            same(
                progress.guarded(open_reader(source, opener)?),
                File::open(&temporary).map_err(failed)?,
            )
            .map_err(|_| t!(L10N, "rover-encryption-check-failed"))?;
            File::open(&temporary).map_err(failed)
        });
    finish(checked, &temporary, &target, mode, false)?;
    fs::remove_file(source).map_err(failed)?;
    Ok(target)
}

/// Writes `contents` locked with `lock` into the new file `target`, checking
/// it opens with `check`.
pub fn lock_bytes(
    target: &Path,
    contents: &[u8],
    lock: &Lock,
    check: &dyn Identity,
) -> Result<(), String> {
    let (written, temporary) = beside(target)?;
    let sealed =
        seal(contents, &[lock], written).and_then(|_| opens_to(&temporary, check, contents));
    finish(sealed, &temporary, target, PRIVATE, false)
}

/// What a small locked file holds, kept from lingering in memory.
pub fn read_locked(source: &Path, opener: &Opener) -> Result<Zeroizing<Vec<u8>>, String> {
    let mut contents = Zeroizing::new(Vec::with_capacity(SMALL));
    open_reader(source, opener)?
        .read_to_end(&mut contents)
        .map_err(|_| t!(L10N, "rover-encryption-damaged"))?;
    Ok(contents)
}

/// Opens only the header of `source`, so `opener` knows its lock.
pub fn read_header(source: &Path, opener: &Opener) -> Result<(), String> {
    open_reader(source, opener).map(drop)
}

/// Writes what `source` holds into `output`.
pub fn open(source: &Path, opener: &Opener, output: File) -> Result<(), String> {
    pour(open_reader(source, opener)?, output)
}

fn pour(mut reader: impl Read, mut output: File) -> Result<(), String> {
    io::copy(&mut reader, &mut output).map_err(|_| t!(L10N, "rover-encryption-damaged"))?;
    output.sync_all().map_err(failed)
}

fn buffered(reader: impl Read) -> impl Read {
    BufReader::with_capacity(READ_BUFFER, reader)
}

fn open_reader(source: &Path, opener: &Opener) -> Result<impl Read, String> {
    decryptor(source)?
        .decrypt(opener.identities())
        .map_err(|error| opener.refusal(&error))
}

/// Locks `path` again with `lock`, as a person changed how it opens.
pub fn rewrite(path: &Path, opener: &Opener, lock: &Lock) -> Result<(), String> {
    replace(path, lock, || open_reader(path, opener))
}

/// Locks `path` again with what `plain` holds now, with the `lock` it had when
/// it was opened, without any password or key.
pub fn store(plain: &Path, path: &Path, lock: &Lock) -> Result<(), String> {
    replace(path, lock, || File::open(plain).map_err(failed))
}

/// Locks what `plain` holds into a new file beside `path`, for when `path`
/// itself can't take it.
pub fn store_beside(plain: &Path, path: &Path, lock: &Lock) -> Result<PathBuf, String> {
    let check = pq::Identity::generate();
    let target = edited_name(path);
    let (written, temporary) = beside(&target)?;
    let sealed = seal(
        File::open(plain).map_err(failed)?,
        &[lock, &check.to_public()],
        written,
    )
    .and_then(|_| opens_to(&temporary, &check, File::open(plain).map_err(failed)?));
    finish(sealed, &temporary, &target, PRIVATE, false)?;
    Ok(target)
}

fn edited_name(path: &Path) -> PathBuf {
    let plain = unlocked_name(path);
    let plain = plain.file_name().unwrap_or_default();
    let (stem, ending) = plain.as_bytes().split_at(ending_at(plain));
    let mut name = OsStr::from_bytes(stem).to_owned();
    name.push(EDITED);
    name.push(OsStr::from_bytes(ending));
    locked_name(&path.with_file_name(name))
}

/// Writes `path` again from `contents`, also to a one-off identity that checks
/// the result and is forgotten after. Its stanza stays behind, opening nothing.
fn replace<R: Read>(
    path: &Path,
    lock: &Lock,
    contents: impl Fn() -> Result<R, String>,
) -> Result<(), String> {
    let check = pq::Identity::generate();
    let mode = fs::metadata(path).map_err(failed)?.permissions().mode();
    let (written, temporary) = beside(path)?;
    let sealed = contents().and_then(|reader| {
        seal(reader, &[lock, &check.to_public()], written)
            .and_then(|_| opens_to(&temporary, &check, contents()?))
    });
    finish(sealed, &temporary, path, mode, true)
}

/// Locks a copy of `source`, opened with `opener` when it's locked itself, to
/// `recipient`, into `output`.
pub fn share(
    source: &Path,
    opener: Option<&Opener>,
    recipient: &dyn Recipient,
    output: File,
) -> Result<(), String> {
    match opener {
        Some(opener) => seal(open_reader(source, opener)?, &[recipient], output),
        None => seal(File::open(source).map_err(failed)?, &[recipient], output),
    }
    .map(drop)
}

fn seal(
    mut reader: impl Read,
    recipients: &[&dyn Recipient],
    output: File,
) -> Result<File, String> {
    let encryptor = Encryptor::with_recipients(recipients.iter().copied())
        .map_err(|error| error.to_string())?;
    let mut writer = encryptor
        .wrap_output(BufWriter::new(output))
        .map_err(failed)?;
    io::copy(&mut reader, &mut writer).map_err(failed)?;
    let output = writer
        .finish()
        .and_then(|mut buffered| {
            buffered.flush()?;
            buffered
                .into_inner()
                .map_err(io::IntoInnerError::into_error)
        })
        .map_err(failed)?;
    output.sync_all().map_err(failed)?;
    Ok(output)
}

fn opens_to(locked: &Path, identity: &dyn Identity, expected: impl Read) -> Result<File, String> {
    let decryptor = Decryptor::new_buffered(BufReader::new(File::open(locked).map_err(failed)?))
        .map_err(|_| t!(L10N, "rover-encryption-check-failed"))?;
    let reader = decryptor
        .decrypt(iter::once(identity))
        .map_err(|_| t!(L10N, "rover-encryption-check-failed"))?;
    match same(reader, expected) {
        Ok(()) => File::open(locked).map_err(failed),
        Err(_) => Err(t!(L10N, "rover-encryption-check-failed")),
    }
}

pub fn same(mut left: impl Read, mut right: impl Read) -> io::Result<()> {
    let mut ours = vec![0; CHUNK];
    let mut theirs = vec![0; CHUNK];
    loop {
        let read = fill(&mut left, &mut ours)?;
        if read != fill(&mut right, &mut theirs)? || ours[..read] != theirs[..read] {
            return Err(io::ErrorKind::InvalidData.into());
        }
        if read == 0 {
            return Ok(());
        }
    }
}

fn fill(reader: &mut impl Read, buffer: &mut [u8]) -> io::Result<usize> {
    let mut filled = 0;
    while filled < buffer.len() {
        match reader.read(&mut buffer[filled..])? {
            0 => break,
            read => filled += read,
        }
    }
    Ok(filled)
}

/// A new private file in the same folder as `target`, with a name nobody can
/// guess, so it can take `target`'s place by renaming.
pub fn beside(target: &Path) -> Result<(File, PathBuf), String> {
    let folder = target
        .parent()
        .ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?;
    let mut name = OsString::from(".");
    name.push(target.file_name().unwrap_or_default());
    name.push(format!(".{}.part", hex(&seeds::random::<8>())));
    let path = folder.join(name);
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(PRIVATE)
        .open(&path)
        .map_err(failed)?;
    Ok((file, path))
}

fn finish(
    written: Result<File, String>,
    temporary: &Path,
    target: &Path,
    mode: u32,
    replacing: bool,
) -> Result<(), String> {
    let placed = written.and_then(|file| {
        file.set_permissions(Permissions::from_mode(mode & 0o7777))
            .map_err(failed)?;
        if replacing {
            fs::rename(temporary, target).map_err(failed)
        } else {
            crate::files::rename_no_replace(temporary, target).map_err(|error| {
                if error.kind() == io::ErrorKind::AlreadyExists {
                    t!(L10N, "rover-files-name-taken")
                } else {
                    failed(error)
                }
            })
        }
    });
    if placed.is_err() {
        let _ = fs::remove_file(temporary);
    }
    placed?;
    if let Some(folder) = target.parent() {
        File::open(folder)
            .and_then(|folder| folder.sync_all())
            .map_err(failed)?;
    }
    Ok(())
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn failed(error: io::Error) -> String {
    error.to_string()
}
