pub mod counts;
pub mod entries;
pub mod folders;
pub(crate) mod identity;
pub mod operations;
pub mod privileged;
pub mod rename;
pub mod text;
pub mod transfer;
pub mod trash;
pub mod watch;

use std::ffi::CString;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, percent_encode};

const URI_PATH: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'!')
    .remove(b'$')
    .remove(b'&')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')')
    .remove(b'*')
    .remove(b'+')
    .remove(b',')
    .remove(b'-')
    .remove(b'.')
    .remove(b'/')
    .remove(b':')
    .remove(b'=')
    .remove(b'@')
    .remove(b'_')
    .remove(b'~');

pub(crate) fn uri_path(path: &Path) -> String {
    percent_encode(path.as_os_str().as_bytes(), URI_PATH).to_string()
}

pub(crate) fn rename_no_replace(from: &Path, to: &Path) -> io::Result<()> {
    match rename_to_free_name(from, to) {
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists && same_entry(from, to) => {
            rename_in_two_steps(from, to)
        }
        result => result,
    }
}

/// Whether both are one entry on a drive that doesn't tell upper and lower case apart.
fn same_entry(from: &Path, to: &Path) -> bool {
    from != to && from.parent() == to.parent() && identity::of_item(from) == identity::of_item(to)
}

fn rename_in_two_steps(from: &Path, to: &Path) -> io::Result<()> {
    let step = from.with_file_name(format!(".rover-rename-{:016x}", getrandom::u64()?));
    rename_to_free_name(from, &step)?;
    rename_to_free_name(&step, to).inspect_err(|_| {
        let _ = rename_to_free_name(&step, from);
    })
}

fn rename_to_free_name(from: &Path, to: &Path) -> io::Result<()> {
    match renameat2_no_replace(from, to) {
        Err(error) if error.raw_os_error() == Some(libc::EINVAL) => {
            if to.try_exists()? {
                return Err(io::ErrorKind::AlreadyExists.into());
            }
            std::fs::rename(from, to)
        }
        result => result,
    }
}

fn renameat2_no_replace(from: &Path, to: &Path) -> io::Result<()> {
    let from = CString::new(from.as_os_str().as_bytes())?;
    let to = CString::new(to.as_os_str().as_bytes())?;
    let result = unsafe {
        libc::renameat2(
            libc::AT_FDCWD,
            from.as_ptr(),
            libc::AT_FDCWD,
            to.as_ptr(),
            libc::RENAME_NOREPLACE,
        )
    };
    if result == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}
