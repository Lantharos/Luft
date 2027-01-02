use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Seek, Write};
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};

use adler::{App, command};
use gio::prelude::FileExt;
use rover_lib::transfers::Activity;
use walkdir::WalkDir;
use zip::write::{SimpleFileOptions, ZipWriter};

use super::{Failure, Job, child, item, local, parent, publish, stage};

struct Input<'a> {
    activity: &'a Activity,
    name: String,
    size: u64,
    done: u64,
    index: usize,
    last: std::time::Instant,
    file: File,
}

impl<'a> Input<'a> {
    fn open(path: &Path, activity: &'a Activity, index: usize, size: u64) -> io::Result<Self> {
        let file = File::open(path)?;

        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        Ok(Self {
            activity,
            file,
            name,
            size,
            done: 0,
            index,
            last: std::time::Instant::now(),
        })
    }
}

impl Read for Input<'_> {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        self.activity.check().map_err(io::Error::other)?;
        let count = self.file.read(bytes)?;
        self.done = (self.done + count as u64).min(self.size);
        if self.last.elapsed() >= std::time::Duration::from_millis(100) {
            self.last = std::time::Instant::now();
            self.activity
                .progress(self.name.clone(), self.done, self.size, self.index);
        }
        Ok(count)
    }
}

impl Seek for Input<'_> {
    fn seek(&mut self, to: io::SeekFrom) -> io::Result<u64> {
        self.activity.check().map_err(io::Error::other)?;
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
        activity: &Activity,
        index: usize,
    ) -> io::Result<()> {
        let meta = fs::symlink_metadata(path)?;
        let read = || {
            Input::open(
                path,
                activity,
                index,
                if relative.parent() == Some(Path::new("")) {
                    meta.len()
                } else {
                    0
                },
            )
            .map(|input| BufReader::with_capacity(256 * 1024, input))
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
) -> super::Result<gio::File> {
    let base = local(folder)?;
    let extension = if zip { "zip" } else { "tar.zst" };
    let destination = child(folder, &format!("{name}.{extension}"))?;
    let scratch = stage(&base)?;
    let path = scratch.path().join("archive");
    let mut writer = Writer::new(File::create_new(&path)?, zip)?;
    let activity = job.activity.as_ref().unwrap().clone();
    for (index, uri) in uris.iter().enumerate() {
        job.index = index;
        let source = local(&item(folder, uri)?)?;
        for entry in WalkDir::new(&source).follow_root_links(false) {
            job.check()?;
            let entry = entry.map_err(io::Error::from)?;
            let path = entry.path();
            let relative = path.strip_prefix(&base).map_err(io::Error::other)?;
            job.progress(&gio::File::for_path(path), 0, 0);
            writer.append(path, relative, &activity, index)?;
        }
    }
    writer.finish()?;
    activity.commit()?;
    publish(&path, &destination)?;
    Ok(destination)
}

pub(super) fn extract(
    job: &mut Job,
    folder: &gio::File,
    uri: &str,
    last: bool,
) -> super::Result<gio::File> {
    let source = item(folder, uri)?;
    let folder = parent(&source)?;
    let path = local(&source)?;
    let invalid = Failure::invalid_source();
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_file() {
        return Err(invalid);
    }
    let scratch = stage(&local(&folder)?)?;
    let output = scratch.path().join("contents");
    fs::create_dir(&output)?;
    let activity = job.activity.as_ref().unwrap().clone();
    let input = Input::open(&path, &activity, job.index, meta.len())?;
    let stem = rover_lib::unpack_archive(&path, input, &output, |path| {
        job.progress(&gio::File::for_path(path), 0, 0)
    })?;
    job.check()?;
    let mut children = fs::read_dir(&output)?;
    let first = children.next().transpose()?;
    let (result, basename) = match (first, children.next().transpose()?) {
        (Some(entry), None) => (entry.path(), PathBuf::from(entry.file_name())),
        _ => (output, PathBuf::from(stem)),
    };
    if basename.as_os_str().is_empty() || matches!(basename.to_str(), Some("." | "..")) {
        return Err(Failure::invalid_name());
    }
    let destination = job.available(&folder, &basename, result.is_dir())?;
    if last {
        activity.commit()?
    } else {
        job.check()?
    }
    publish(&result, &destination)?;
    Ok(destination)
}

/// Offers to install the apps among what came out of an archive.
#[command]
pub async fn offer_apps(app: App, uris: Vec<String>) -> Result<(), String> {
    let apps: Vec<_> = adler::blocking(move || {
        uris.iter()
            .filter_map(|uri| gio::File::for_uri(uri).path())
            .filter(|path| rover_lib::holds_app(path))
            .collect()
    })
    .await;
    for path in apps {
        rover_lib::offer_app(&path, app.activation_token().await.as_deref())?;
    }
    Ok(())
}
