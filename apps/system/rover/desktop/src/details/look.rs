use std::ffi::{CStr, CString};
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::l10n::L10N;

const ATTRIBUTE: &CStr = c"user.luft.look";
const LONGEST: usize = 64;

#[derive(Clone, PartialEq, Serialize, Deserialize, Type)]
pub struct FolderLook {
    pub icon: Option<String>,
    pub color: Option<String>,
}

impl FolderLook {
    fn parse(value: &[u8]) -> Option<Self> {
        let (icon, color) = std::str::from_utf8(value).ok()?.split_once(':')?;
        let named = |name: &str| (!name.is_empty()).then(|| name.to_owned());
        Some(Self {
            icon: named(icon),
            color: named(color),
        })
    }

    fn value(&self) -> String {
        format!(
            "{}:{}",
            self.icon.as_deref().unwrap_or_default(),
            self.color.as_deref().unwrap_or_default()
        )
    }
}

pub fn read(path: &Path) -> Option<FolderLook> {
    let path = CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut value = [0_u8; LONGEST];
    let length = unsafe {
        libc::getxattr(
            path.as_ptr(),
            ATTRIBUTE.as_ptr(),
            value.as_mut_ptr().cast(),
            value.len(),
        )
    };
    let length = usize::try_from(length).ok()?;
    FolderLook::parse(&value[..length])
}

pub fn copy(source: &Path, target: &Path) -> io::Result<()> {
    match read(source) {
        Some(look) => write(target, Some(&look)),
        None => Ok(()),
    }
}

pub fn set(path: &Path, look: Option<&FolderLook>) -> Result<(), String> {
    write(path, look).map_err(|e| explain(&e))
}

fn write(path: &Path, look: Option<&FolderLook>) -> io::Result<()> {
    let path = CString::new(path.as_os_str().as_bytes())?;
    let result = match look {
        Some(look) => {
            let value = look.value();
            unsafe {
                libc::setxattr(
                    path.as_ptr(),
                    ATTRIBUTE.as_ptr(),
                    value.as_ptr().cast(),
                    value.len(),
                    0,
                )
            }
        }
        None => unsafe { libc::removexattr(path.as_ptr(), ATTRIBUTE.as_ptr()) },
    };
    if result == 0 {
        return Ok(());
    }
    match io::Error::last_os_error() {
        error if look.is_none() && error.raw_os_error() == Some(libc::ENODATA) => Ok(()),
        error => Err(error),
    }
}

fn explain(error: &io::Error) -> String {
    match error.raw_os_error() {
        Some(libc::ENOTSUP) => t!(L10N, "rover-look-unsupported"),
        Some(libc::EPERM | libc::EACCES) => t!(L10N, "rover-look-not-owner"),
        Some(libc::EROFS) => t!(L10N, "rover-look-read-only"),
        _ => error.to_string(),
    }
}
