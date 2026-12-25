use std::ffi::CString;
use std::fs::{self, DirBuilder, File, Metadata, OpenOptions};
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt, OpenOptionsExt, symlink};
use std::path::{Path, PathBuf};

use luft_i18n::t;

use super::resolve::available_destination;
use super::seen::Seen;
use super::tracker::{Mode, Tracker};
use crate::details::look;
use crate::files::operations::Resolution;
use crate::files::privileged::{self, is_permission_error, remove_path};
use crate::l10n::L10N;
use luft_files::data;

const PERMISSION_BITS: u32 = 0o777;
const OWNER_ACCESS: u32 = 0o700;

enum Placed {
    Directory,
    Empty,
    File(File, File),
}

pub(super) fn copy_to(
    source: &Path,
    mut target: PathBuf,
    record: bool,
    tracker: &mut Tracker,
) -> Result<(), String> {
    tracker.guard()?;
    let metadata = fs::symlink_metadata(source).map_err(|error| error.to_string())?;
    if record {
        tracker.seen = Seen::default();
    }
    let placed = loop {
        match place(source, &target, &metadata) {
            Ok(placed) => break placed,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                match tracker.resolve(source, &target)? {
                    Resolution::Skip => return tracker.mark_done(source),
                    Resolution::KeepBoth => {
                        target = available_destination(source, parent(&target))?;
                    }
                    Resolution::Replace => tracker.trash_existing(&target)?,
                    Resolution::Merge => return merge(source, &target, tracker),
                }
            }
            Err(_) if may_stay_behind(&metadata, tracker.mode) => {
                tracker.queue.leave_out(tracker.id);
                return tracker.add_item(source);
            }
            Err(error) if is_permission_error(&error) => {
                if tracker.claims(&target) {
                    tracker.settle()?;
                    continue;
                }
                return copy_elevated(source, &target, &metadata, record, tracker);
            }
            Err(error) => return Err(error.to_string()),
        }
    };
    if let Err(error) = fill(source, &target, placed, &metadata, tracker) {
        let _ = remove_path(&target);
        return Err(error);
    }
    tracker.seen.add(source, &metadata);
    if record {
        tracker.placed(source, &target);
    }
    Ok(())
}

fn place(source: &Path, target: &Path, metadata: &Metadata) -> io::Result<Placed> {
    let mode = metadata.mode() & PERMISSION_BITS;
    if metadata.is_dir() {
        DirBuilder::new()
            .mode(mode | OWNER_ACCESS)
            .create(target)
            .map(|()| Placed::Directory)
    } else if metadata.is_symlink() {
        symlink(fs::read_link(source)?, target).map(|()| Placed::Empty)
    } else if metadata.is_file() {
        let input = File::open(source)?;
        let output = OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(mode)
            .open(target)?;
        Ok(Placed::File(input, output))
    } else {
        make_node(target, metadata).map(|()| Placed::Empty)
    }
}

/// Makes a pipe, socket or device like the one `metadata` is from. Opening
/// one to copy it would wait for whoever is on the other end.
fn make_node(target: &Path, metadata: &Metadata) -> io::Result<()> {
    let path = CString::new(target.as_os_str().as_bytes())?;
    if unsafe { libc::mknod(path.as_ptr(), metadata.mode(), metadata.rdev()) } != 0 {
        return Err(io::Error::last_os_error());
    }
    fs::set_permissions(target, metadata.permissions())
}

/// Whether an item that couldn't be made can be left out. Pipes and sockets
/// hold nothing, but moving a device without its copy would lose it.
fn may_stay_behind(metadata: &Metadata, mode: Mode) -> bool {
    let kind = metadata.file_type();
    kind.is_fifo()
        || kind.is_socket()
        || (mode == Mode::Copy && (kind.is_block_device() || kind.is_char_device()))
}

fn fill(
    source: &Path,
    target: &Path,
    placed: Placed,
    metadata: &Metadata,
    tracker: &mut Tracker,
) -> Result<(), String> {
    match placed {
        Placed::Directory => {
            tracker.add_item(target)?;
            for child in fs::read_dir(source).map_err(|error| error.to_string())? {
                let child = child.map_err(|error| error.to_string())?.path();
                let name = child
                    .file_name()
                    .ok_or_else(|| t!(L10N, "rover-files-invalid-file-name"))?;
                copy_to(&child, target.join(name), false, tracker)?;
            }
            let folder = File::open(target).map_err(|error| error.to_string())?;
            folder
                .set_permissions(metadata.permissions())
                .map_err(|error| error.to_string())?;
            if let Ok(from) = File::open(source) {
                let _ = data::attributes(&from, &folder);
            }
            let _ = look::copy(source, target);
            if let Ok(modified) = metadata.modified() {
                let _ = folder.set_modified(modified);
            }
            Ok(())
        }
        Placed::Empty => tracker.add_item(target),
        Placed::File(input, output) => stream(source, input, output, tracker),
    }
}

fn merge(source: &Path, target: &Path, tracker: &mut Tracker) -> Result<(), String> {
    tracker.add_item(target)?;
    for child in fs::read_dir(source).map_err(|error| error.to_string())? {
        let child = child.map_err(|error| error.to_string())?.path();
        let name = child
            .file_name()
            .ok_or_else(|| t!(L10N, "rover-files-invalid-file-name"))?;
        copy_to(&child, target.join(name), true, tracker)?;
    }
    if tracker.mode == Mode::Move {
        tracker.leave(source);
    }
    Ok(())
}

fn stream(source: &Path, input: File, output: File, tracker: &mut Tracker) -> Result<(), String> {
    tracker.set_file(source);
    let metadata = input.metadata().map_err(|error| error.to_string())?;
    data::contents(&input, &output, metadata.len(), |bytes| {
        tracker.add_bytes(bytes, source);
        tracker.guard().map_err(io::Error::other)
    })
    .map_err(|error| error.to_string())?;
    let _ = data::attributes(&input, &output);
    output
        .set_permissions(metadata.permissions())
        .map_err(|error| error.to_string())?;
    if let Ok(modified) = metadata.modified() {
        let _ = output.set_modified(modified);
    }
    data::close(output).map_err(|error| error.to_string())?;
    tracker.add_item(source)
}

fn copy_elevated(
    source: &Path,
    target: &Path,
    metadata: &Metadata,
    record: bool,
    tracker: &mut Tracker,
) -> Result<(), String> {
    let target = if target.symlink_metadata().is_ok() {
        available_destination(source, parent(target))?
    } else {
        target.to_path_buf()
    };
    if record {
        return tracker.defer(source, target);
    }
    privileged::copy(&[(source.to_path_buf(), target)])?;
    tracker.seen.add(source, metadata);
    tracker.mark_done(source)
}

pub(super) fn parent(path: &Path) -> &Path {
    path.parent().unwrap_or(Path::new("/"))
}
