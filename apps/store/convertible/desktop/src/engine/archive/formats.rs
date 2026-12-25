use std::ffi::OsString;
use std::fs::File;
use std::io::{self, BufReader, BufWriter, Read, Seek, Write};
use std::os::unix::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use bzip2::read::BzDecoder;
use bzip2::write::BzEncoder;
use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use liblzma::read::XzDecoder;
use liblzma::write::XzEncoder;
use sevenz_rust2::{ArchiveEntry, ArchiveReader, ArchiveWriter, Password};
use tar::{Archive, Builder, EntryType, Header};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use super::entries::{Entry, Kind, Sink, Visit, safe_path};
use crate::engine::error::{Failure, Result};
use crate::l10n::L10N;
use luft_i18n::t;

const LONGEST_LINK: u64 = libc::PATH_MAX as u64;
const DOS_FOLDER: u32 = 0x10;
const DOS_FILE: u32 = 0x20;
const HAS_UNIX_MODE: u32 = 0x8000;
const PERMISSIONS: u32 = 0o7777;

fn link_target(content: &mut dyn Read) -> io::Result<PathBuf> {
    let mut target = Vec::new();
    content.take(LONGEST_LINK).read_to_end(&mut target)?;
    Ok(OsString::from_vec(target).into())
}

fn relative_to(link: &Path, target: &Path) -> PathBuf {
    let folder = link.parent().unwrap_or(Path::new(""));
    let shared = folder
        .components()
        .zip(target.components())
        .take_while(|(one, other)| one == other)
        .count();
    let up = folder.components().skip(shared).map(|_| "..".as_ref());
    let down = target.components().skip(shared);
    up.chain(down.map(|part| part.as_os_str())).collect()
}

fn tar_reader(path: &Path, id: &str) -> Result<Box<dyn Read>> {
    let file = BufReader::new(File::open(path)?);
    Ok(match id {
        "tar.gz" => Box::new(GzDecoder::new(file)),
        "tar.xz" => Box::new(XzDecoder::new(file)),
        "tar.zst" => Box::new(zstd::Decoder::new(file)?),
        "tar.bz2" => Box::new(BzDecoder::new(file)),
        _ => Box::new(file),
    })
}

fn visit_tar(path: &Path, id: &str, visit: &mut Visit<'_>) -> Result<()> {
    let mut archive = Archive::new(tar_reader(path, id)?);
    for item in archive.entries()? {
        let mut item = item?;
        let name = item.path()?.to_string_lossy().into_owned();
        let Some(safe) = safe_path(&name) else {
            continue;
        };
        let leads_to = item.link_name()?;
        let kind = match (item.header().entry_type(), leads_to) {
            (EntryType::Regular | EntryType::Continuous | EntryType::GNUSparse, _) => Kind::File,
            (EntryType::Directory, _) => Kind::Folder,
            (EntryType::Symlink, Some(target)) => Kind::Link(target.into_owned()),
            (EntryType::Link, Some(target)) => match safe_path(&target.to_string_lossy()) {
                Some(target) => Kind::Link(relative_to(&safe, &target)),
                None => continue,
            },
            (EntryType::Fifo | EntryType::Char | EntryType::Block, _) => {
                return Err(Failure::new(t!(L10N, "failure-special-file", name = name)));
            }
            _ => continue,
        };
        let entry = Entry {
            path: safe,
            kind,
            mode: item.header().mode().unwrap_or(0o644),
            modified: item
                .header()
                .mtime()
                .ok()
                .map(|time| UNIX_EPOCH + Duration::from_secs(time)),
            size: item.size(),
        };
        visit(&entry, &mut item)?;
    }
    Ok(())
}

fn zip_time(value: Option<zip::DateTime>) -> Option<SystemTime> {
    let value = value?;
    let month = time::Month::try_from(value.month()).ok()?;
    let date = time::Date::from_calendar_date(i32::from(value.year()), month, value.day()).ok()?;
    let clock = time::Time::from_hms(value.hour(), value.minute(), value.second()).ok()?;
    Some(
        time::PrimitiveDateTime::new(date, clock)
            .assume_utc()
            .into(),
    )
}

fn visit_zip(path: &Path, visit: &mut Visit<'_>) -> Result<()> {
    let mut archive =
        ZipArchive::new(BufReader::new(File::open(path)?)).map_err(Failure::damaged)?;
    for index in 0..archive.len() {
        let mut item = archive.by_index(index).map_err(|error| match error {
            zip::result::ZipError::UnsupportedArchive(detail) if detail.contains("Password") => {
                Failure::new(t!(L10N, "failure-password"))
            }
            other => Failure::damaged(other),
        })?;
        let Some(safe) = item
            .enclosed_name()
            .and_then(|name| safe_path(&name.to_string_lossy()))
        else {
            continue;
        };
        let kind = if item.is_symlink() {
            Kind::Link(link_target(&mut item)?)
        } else if item.is_dir() {
            Kind::Folder
        } else {
            Kind::File
        };
        let entry = Entry {
            path: safe,
            kind,
            mode: item.unix_mode().unwrap_or(0o644),
            modified: zip_time(item.last_modified()),
            size: item.size(),
        };
        visit(&entry, &mut item)?;
    }
    Ok(())
}

fn visit_seven(path: &Path, visit: &mut Visit<'_>) -> Result<()> {
    let mut archive = ArchiveReader::open(path, Password::empty()).map_err(seven_failure)?;
    archive
        .for_each_entries(|item, reader| {
            let Some(safe) = safe_path(item.name()) else {
                return Ok(true);
            };
            let mode = (item.has_windows_attributes
                && item.windows_attributes & HAS_UNIX_MODE != 0)
                .then_some(item.windows_attributes >> 16);
            let kind = if item.is_directory() {
                Kind::Folder
            } else if mode.is_some_and(|mode| mode & libc::S_IFMT == libc::S_IFLNK) {
                Kind::Link(link_target(reader)?)
            } else {
                Kind::File
            };
            let entry = Entry {
                path: safe,
                kind,
                mode: mode.unwrap_or(0o644),
                modified: item
                    .has_last_modified_date
                    .then(|| item.last_modified_date.into()),
                size: item.size(),
            };
            visit(&entry, reader)
                .map_err(|failure| sevenz_rust2::Error::Other(failure.0.into()))?;
            Ok(true)
        })
        .map_err(seven_failure)
}

fn seven_failure(error: sevenz_rust2::Error) -> Failure {
    match error {
        sevenz_rust2::Error::PasswordRequired | sevenz_rust2::Error::MaybeBadPassword(_) => {
            Failure::new(t!(L10N, "failure-password"))
        }
        sevenz_rust2::Error::UnsupportedCompressionMethod(method) if method.contains("AES") => {
            Failure::new(t!(L10N, "failure-password"))
        }
        other => Failure::damaged(other),
    }
}

pub fn visit_archive(path: &Path, id: &str, visit: &mut Visit<'_>) -> Result<()> {
    match id {
        "zip" => visit_zip(path, visit),
        "7z" => visit_seven(path, visit),
        _ => visit_tar(path, id, visit),
    }
}

struct TarSink<W: Write> {
    builder: Builder<W>,
    close: fn(W) -> io::Result<()>,
}

impl<W: Write> Sink for TarSink<W> {
    fn add(&mut self, entry: &Entry, content: &mut dyn Read) -> Result<()> {
        let mut header = Header::new_gnu();
        header.set_size(match entry.kind {
            Kind::File => entry.size,
            _ => 0,
        });
        header.set_mode(entry.mode & PERMISSIONS);
        let seconds = entry
            .modified
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok());
        header.set_mtime(seconds.map_or(0, |time| time.as_secs()));
        header.set_entry_type(match &entry.kind {
            Kind::Folder => EntryType::Directory,
            Kind::File => EntryType::Regular,
            Kind::Link(_) => EntryType::Symlink,
        });
        match &entry.kind {
            Kind::Link(target) => {
                self.builder.append_link(&mut header, &entry.path, target)?;
            }
            _ => self
                .builder
                .append_data(&mut header, &entry.path, content)?,
        }
        Ok(())
    }

    fn finish(self: Box<Self>) -> Result<()> {
        let inner = self.builder.into_inner()?;
        (self.close)(inner)?;
        Ok(())
    }
}

fn tar_sink<W: Write + 'static>(writer: W, close: fn(W) -> io::Result<()>) -> Box<dyn Sink> {
    let mut builder = Builder::new(writer);
    builder.mode(tar::HeaderMode::Complete);
    Box::new(TarSink { builder, close })
}

struct ZipSink<W: Write + Seek> {
    writer: ZipWriter<W>,
    level: i64,
}

impl<W: Write + Seek> Sink for ZipSink<W> {
    fn add(&mut self, entry: &Entry, content: &mut dyn Read) -> Result<()> {
        let name = entry.path.to_string_lossy();
        let mut options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(self.level))
            .unix_permissions(entry.mode & 0o777)
            .large_file(entry.size >= u64::from(u32::MAX));
        if let Some(time) = entry.modified.and_then(zip_stamp) {
            options = options.last_modified_time(time);
        }
        match &entry.kind {
            Kind::Folder => self.writer.add_directory(name, options),
            Kind::Link(target) => self
                .writer
                .add_symlink(name, target.to_string_lossy(), options),
            Kind::File => self.writer.start_file(name, options),
        }
        .map_err(Failure::damaged)?;
        if let Kind::File = entry.kind {
            io::copy(content, &mut self.writer)?;
        }
        Ok(())
    }

    fn finish(self: Box<Self>) -> Result<()> {
        self.writer.finish().map_err(Failure::damaged)?;
        Ok(())
    }
}

fn zip_stamp(time: SystemTime) -> Option<zip::DateTime> {
    let moment = time::OffsetDateTime::from(time);
    let year = u16::try_from(moment.year()).ok()?;
    zip::DateTime::from_date_and_time(
        year,
        moment.month().into(),
        moment.day(),
        moment.hour(),
        moment.minute(),
        moment.second(),
    )
    .ok()
}

struct SevenSink {
    writer: ArchiveWriter<File>,
}

impl Sink for SevenSink {
    fn add(&mut self, entry: &Entry, content: &mut dyn Read) -> Result<()> {
        let name = entry.path.to_string_lossy().into_owned();
        let mut item = match entry.kind {
            Kind::Folder => ArchiveEntry::new_directory(&name),
            _ => ArchiveEntry::new_file(&name),
        };
        let (dos, unix) = match entry.kind {
            Kind::Folder => (DOS_FOLDER, libc::S_IFDIR),
            Kind::File => (DOS_FILE, libc::S_IFREG),
            Kind::Link(_) => (DOS_FILE, libc::S_IFLNK),
        };
        item.has_windows_attributes = true;
        item.windows_attributes = dos | HAS_UNIX_MODE | ((unix | entry.mode & PERMISSIONS) << 16);
        if let Some(modified) = entry.modified.and_then(|time| time.try_into().ok()) {
            item.has_last_modified_date = true;
            item.last_modified_date = modified;
        }
        let mut target: &[u8];
        let source: Option<&mut dyn Read> = match &entry.kind {
            Kind::Folder => None,
            Kind::File => Some(content),
            Kind::Link(path) => {
                target = path.as_os_str().as_bytes();
                Some(&mut target)
            }
        };
        self.writer
            .push_archive_entry(item, source)
            .map_err(Failure::damaged)?;
        Ok(())
    }

    fn finish(self: Box<Self>) -> Result<()> {
        self.writer.finish()?;
        Ok(())
    }
}

pub fn archive_sink(path: &Path, id: &str, level: u8) -> Result<Box<dyn Sink>> {
    let level = u32::from(level.clamp(1, 9));
    let file = BufWriter::new(File::create(path)?);
    Ok(match id {
        "zip" => Box::new(ZipSink {
            writer: ZipWriter::new(file),
            level: i64::from(level),
        }),
        "7z" => Box::new(SevenSink {
            writer: ArchiveWriter::create(path).map_err(Failure::damaged)?,
        }),
        "tar.gz" => tar_sink(GzEncoder::new(file, Compression::new(level)), |writer| {
            writer.finish()?.flush()
        }),
        "tar.xz" => tar_sink(XzEncoder::new(file, level), |writer| {
            writer.finish()?.flush()
        }),
        "tar.zst" => tar_sink(zstd::Encoder::new(file, level as i32)?, |writer| {
            writer.finish()?.flush()
        }),
        "tar.bz2" => tar_sink(
            BzEncoder::new(file, bzip2::Compression::new(level)),
            |writer| writer.finish()?.flush(),
        ),
        _ => tar_sink(file, |mut writer| writer.flush()),
    })
}
