use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Seek, Write};
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};

use gio::prelude::*;
use luft_unpack::{Rules, unpack_tar, unpack_zip};
use walkdir::WalkDir;
use zip::write::{SimpleFileOptions, ZipWriter};

use super::{Failure, Job, Result, child, item, local, publish, stage};

struct Input<'a> {
    cancel: &'a gio::Cancellable,
    file: File,
}

impl Read for Input<'_> {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        self.cancel
            .set_error_if_cancelled()
            .map_err(io::Error::other)?;
        self.file.read(bytes)
    }
}

impl Seek for Input<'_> {
    fn seek(&mut self, to: io::SeekFrom) -> io::Result<u64> {
        self.file.seek(to)
    }
}

fn modified(meta: &fs::Metadata) -> Option<zip::DateTime> {
    let date = gio::glib::DateTime::from_unix_local(meta.mtime()).ok()?;
    zip::DateTime::from_date_and_time(
        date.year() as u16,
        date.month() as u8,
        date.day_of_month() as u8,
        date.hour() as u8,
        date.minute() as u8,
        date.second() as u8,
    )
    .ok()
}

enum Writer {
    Zip(Box<ZipWriter<BufWriter<File>>>),
    Tar(tar::Builder<zstd::Encoder<'static, BufWriter<File>>>),
}

impl Writer {
    fn new(output: File, zip: bool) -> io::Result<Self> {
        let output = BufWriter::new(output);
        Ok(if zip {
            Self::Zip(Box::new(ZipWriter::new(output)))
        } else {
            let mut writer = tar::Builder::new(zstd::Encoder::new(output, 3)?);
            writer.follow_symlinks(false);
            Self::Tar(writer)
        })
    }
    fn append(
        &mut self,
        path: &Path,
        relative: &Path,
        cancel: &gio::Cancellable,
    ) -> io::Result<()> {
        let meta = fs::symlink_metadata(path)?;
        let read = || {
            File::open(path)
                .map(|file| BufReader::with_capacity(256 * 1024, Input { cancel, file }))
        };
        match self {
            Self::Zip(writer) => {
                let name = relative.to_str().ok_or(io::ErrorKind::InvalidData)?;
                let mut opts = SimpleFileOptions::default()
                    .unix_permissions(meta.permissions().mode() & 0o777);
                if let Some(time) = modified(&meta) {
                    opts = opts.last_modified_time(time);
                }
                if meta.is_dir() {
                    writer.add_directory(format!("{name}/"), opts)?;
                } else if meta.is_symlink() {
                    let dest = fs::read_link(path)?;
                    writer.add_symlink(
                        name,
                        dest.to_str().ok_or(io::ErrorKind::InvalidData)?,
                        opts,
                    )?;
                } else if meta.is_file() {
                    writer.start_file(name, opts.large_file(meta.len() >= u32::MAX as u64))?;
                    io::copy(&mut read()?, writer)?;
                } else {
                    return Err(io::ErrorKind::Unsupported.into());
                }
            }
            Self::Tar(writer) => {
                if meta.is_file() {
                    let mut header = tar::Header::new_gnu();
                    header.set_metadata(&meta);
                    writer.append_data(&mut header, relative, read()?)?;
                } else if meta.is_dir() || meta.is_symlink() {
                    writer.append_path_with_name(path, relative)?;
                } else {
                    return Err(io::ErrorKind::Unsupported.into());
                }
            }
        }
        Ok(())
    }
    fn finish(self) -> io::Result<()> {
        match self {
            Self::Zip(writer) => writer.finish()?.flush(),
            Self::Tar(writer) => writer.into_inner()?.finish()?.flush(),
        }
    }
}

pub(super) fn compress(
    job: &mut Job,
    folder: &gio::File,
    uris: &[String],
    name: &str,
    zip: bool,
) -> Result<gio::File> {
    let base = local(folder)?;
    let extension = if zip { "zip" } else { "tar.zst" };
    let destination = child(folder, &format!("{name}.{extension}"))?;
    let scratch = stage(&base)?;
    let path = scratch.path().join("archive");
    let mut writer = Writer::new(File::create_new(&path)?, zip)?;
    for uri in uris {
        let source = local(&item(folder, uri)?)?;
        for entry in WalkDir::new(&source).follow_root_links(false) {
            job.check()?;
            let entry = entry.map_err(io::Error::from)?;
            let path = entry.path();
            let relative = path.strip_prefix(&base).map_err(io::Error::other)?;
            job.progress(&gio::File::for_path(path), 0, 0);
            writer.append(path, relative, &job.cancel)?;
        }
    }
    writer.finish()?;
    job.check()?;
    publish(&path, &destination)?;
    Ok(destination)
}

const RULES: Rules = Rules {
    max_bytes: u64::MAX,
    max_entries: u32::MAX,
    outward_links: false,
    keep_metadata: true,
};

pub(super) fn extract(job: &mut Job, folder: &gio::File, uri: &str) -> Result<gio::File> {
    let source = item(folder, uri)?;
    let path = local(&source)?;
    let invalid = Failure::Message("rover-files-invalid-source");
    if !fs::symlink_metadata(&path)?.is_file() {
        return Err(invalid);
    }
    let name = path.file_name().and_then(|n| n.to_str()).ok_or(invalid)?;
    let lowercase = name.to_ascii_lowercase();
    let suffix = [".tar.gz", ".tgz", ".tar.zst", ".tzst", ".tar", ".zip"]
        .into_iter()
        .find(|part| lowercase.ends_with(part))
        .ok_or(Failure::Message("rover-files-invalid-source"))?;
    let base = local(folder)?;
    let scratch = stage(&base)?;
    let output = scratch.path().join("contents");
    fs::create_dir(&output)?;
    let cancel = job.cancel.clone();
    let input = BufReader::with_capacity(
        256 * 1024,
        Input {
            cancel: &cancel,
            file: File::open(&path)?,
        },
    );
    let report = |path: &Path| job.progress(&gio::File::for_path(path), 0, 0);
    match suffix {
        ".zip" => unpack_zip(input, &output, RULES, report),
        ".tar.gz" | ".tgz" => unpack_tar(
            flate2::read::MultiGzDecoder::new(input),
            &output,
            RULES,
            report,
        ),
        ".tar.zst" | ".tzst" => unpack_tar(zstd::Decoder::new(input)?, &output, RULES, report),
        _ => unpack_tar(input, &output, RULES, report),
    }
    .map_err(io::Error::from)?;
    job.check()?;
    let mut children = fs::read_dir(&output)?;
    let first = children.next().transpose()?;
    let (result, basename) = match (first, children.next().transpose()?) {
        (Some(entry), None) => (entry.path(), PathBuf::from(entry.file_name())),
        _ => (output, PathBuf::from(&name[..name.len() - suffix.len()])),
    };
    if basename.as_os_str().is_empty() || matches!(basename.to_str(), Some("." | "..")) {
        return Err(Failure::Message("rover-files-invalid-file-name"));
    }
    let destination = job.available(folder, &basename, result.is_dir())?;
    publish(&result, &destination)?;
    Ok(destination)
}
