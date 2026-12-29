use std::collections::HashSet;
use std::ffi::CString;
use std::fs;
use std::io::Read;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::SystemTime;

use luft_i18n::t;
use parking_lot::Mutex;
use rustc_hash::FxHashMap;
use serde::Serialize;
use specta::Type;

use super::privileged::{self, is_permission_error};
use super::rename::valid_name;
use crate::encryption;
use crate::files::text::name_of;
use crate::history::{History, Step};
use crate::l10n::L10N;
use crate::locations::{cloud, drives, network};

#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_hidden: bool,
    pub size: u64,
    pub modified: Option<i64>,
    pub mime_type: Option<String>,
    pub extension: Option<String>,
    pub writable: bool,
    pub locked: Option<Locked>,
}

/// How an entry is encrypted: a locked file, a locked vault, or a vault
/// unlocked and showing its files.
#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "camelCase")]
pub enum Locked {
    File,
    Vault,
    OpenVault,
}

fn locked(path: &Path, is_dir: bool, metadata: &fs::Metadata) -> Option<Locked> {
    if !is_dir {
        return encryption::files::is_locked(path).then_some(Locked::File);
    }
    if encryption::vault::is_vault(path) {
        return Some(Locked::Vault);
    }
    let shown_by_vault = encryption::vault::is_vault(&encryption::vault::locked_name(path))
        && path
            .parent()
            .and_then(|parent| fs::metadata(parent).ok())
            .is_some_and(|parent| parent.dev() != metadata.dev());
    shown_by_vault.then_some(Locked::OpenVault)
}

#[derive(Debug, Serialize, Type)]
pub struct DirectoryContents {
    pub path: String,
    pub entries: Vec<FileEntry>,
    pub writable: bool,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct UserDirs {
    pub home: String,
    pub documents: Option<String>,
    pub downloads: Option<String>,
    pub pictures: Option<String>,
    pub videos: Option<String>,
    pub music: Option<String>,
}

pub fn list_directory(path: String, show_hidden: bool) -> Result<DirectoryContents, String> {
    let directory = PathBuf::from(&path);
    if !directory.is_dir() {
        return Err(if directory.exists() {
            t!(L10N, "rover-files-not-folder", path = path.as_str())
        } else {
            t!(L10N, "rover-files-missing", path = path.as_str())
        });
    }

    let drives = drives::drive_folders();

    let entries = fs::read_dir(&directory)
        .map_err(|error| error.to_string())?
        .flatten()
        .filter(|entry| show_hidden || !entry.file_name().as_encoded_bytes().starts_with(b"."))
        .map(|entry| entry.path())
        .filter(|entry_path| !drives.contains(entry_path))
        .filter_map(|entry_path| file_entry(&entry_path).ok())
        .collect();
    let entries = without_open_vaults(entries);

    Ok(DirectoryContents {
        writable: writable(&directory),
        path,
        entries,
    })
}

/// Leaves out the vaults whose files show beside them, unlocked.
fn without_open_vaults(entries: Vec<FileEntry>) -> Vec<FileEntry> {
    let open: HashSet<PathBuf> = entries
        .iter()
        .filter(|entry| entry.locked == Some(Locked::OpenVault))
        .map(|entry| encryption::vault::locked_name(Path::new(&entry.path)))
        .collect();
    if open.is_empty() {
        return entries;
    }
    entries
        .into_iter()
        .filter(|entry| !open.contains(Path::new(&entry.path)))
        .collect()
}

fn writable(directory: &Path) -> bool {
    CString::new(directory.as_os_str().as_bytes())
        .is_ok_and(|path| unsafe { libc::access(path.as_ptr(), libc::W_OK) } == 0)
}

pub fn existing(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|path| fs::symlink_metadata(path).is_ok())
        .collect()
}

pub fn get_file_info(path: String) -> Result<FileEntry, String> {
    file_entry(Path::new(&path)).map_err(|error| error.to_string())
}

pub fn create_empty_file(file_path: &Path) -> Result<(), String> {
    match fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(file_path)
    {
        Ok(_) => {}
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            return Err(t!(
                L10N,
                "rover-files-file-exists",
                path = file_path.display().to_string()
            ));
        }
        Err(error) if is_permission_error(&error) => {
            privileged::make_file(file_path)?;
        }
        Err(error) => return Err(error.to_string()),
    }
    Ok(())
}

pub fn create_empty_folder(dir_path: &Path) -> Result<(), String> {
    match fs::create_dir(dir_path) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            return Err(folder_exists(dir_path));
        }
        Err(error) if is_permission_error(&error) => {
            if !privileged::make_folder(dir_path)? {
                return Err(folder_exists(dir_path));
            }
        }
        Err(error) => return Err(error.to_string()),
    }
    Ok(())
}

pub fn rename_entry(old_path: &Path, new_path: &Path) -> Result<(), String> {
    match super::rename_no_replace(old_path, new_path) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            return Err(t!(L10N, "rover-files-name-taken"));
        }
        Err(error) if is_permission_error(&error) => {
            privileged::rename(old_path, new_path)?;
        }
        Err(error) => return Err(error.to_string()),
    }
    Ok(())
}

pub fn create_file(path: String, name: String, history: &History) -> Result<FileEntry, String> {
    let file_path = PathBuf::from(path).join(valid_name(&name)?);
    create_empty_file(&file_path)?;
    record_created(&file_path, history);
    file_entry(&file_path).map_err(|error| error.to_string())
}

pub fn create_directory(
    path: String,
    name: String,
    history: &History,
) -> Result<FileEntry, String> {
    let dir_path = PathBuf::from(path).join(valid_name(&name)?);
    create_empty_folder(&dir_path)?;
    record_created(&dir_path, history);
    file_entry(&dir_path).map_err(|error| error.to_string())
}

fn folder_exists(path: &Path) -> String {
    t!(
        L10N,
        "rover-files-folder-exists",
        path = path.display().to_string()
    )
}

pub fn rename_item(path: String, new_name: String, history: &History) -> Result<FileEntry, String> {
    let old_path = PathBuf::from(path);
    let parent = old_path
        .parent()
        .ok_or_else(|| t!(L10N, "rover-files-rename-root"))?;
    let new_path = parent.join(crate::encryption::keep_hidden_suffix(
        &old_path,
        valid_name(&new_name)?,
    ));

    rename_entry(&old_path, &new_path)?;
    history.record(
        t!(
            L10N,
            "rover-history-renamed",
            from = name_of(&old_path),
            to = name_of(&new_path)
        ),
        t!(
            L10N,
            "rover-history-renamed-back",
            from = name_of(&new_path),
            to = name_of(&old_path)
        ),
        vec![Step::Moved {
            from: old_path,
            to: new_path.clone(),
        }],
        false,
    );
    file_entry(&new_path).map_err(|error| error.to_string())
}

fn record_created(path: &Path, history: &History) {
    history.record(
        t!(L10N, "rover-history-created", name = name_of(path)),
        t!(
            L10N,
            "rover-history-trashed",
            count = 1,
            name = name_of(path)
        ),
        vec![Step::Created(path.to_path_buf())],
        false,
    );
}

pub fn user_dirs() -> Option<UserDirs> {
    let display = |path: PathBuf| path.to_string_lossy().into_owned();
    Some(UserDirs {
        home: dirs::home_dir().map(display)?,
        documents: dirs::document_dir().map(display),
        downloads: dirs::download_dir().map(display),
        pictures: dirs::picture_dir().map(display),
        videos: dirs::video_dir().map(display),
        music: dirs::audio_dir().map(display),
    })
}

pub(crate) fn file_entry(path: &Path) -> std::io::Result<FileEntry> {
    let metadata = fs::symlink_metadata(path)?;
    let target = if metadata.is_symlink() {
        fs::metadata(path).ok()
    } else {
        Some(metadata.clone())
    };
    let is_dir = target.as_ref().is_some_and(fs::Metadata::is_dir);
    let is_file = target.as_ref().is_some_and(fs::Metadata::is_file);
    let locked = target
        .as_ref()
        .and_then(|target| locked(path, is_dir, target));
    let shown = match locked {
        Some(Locked::File | Locked::Vault) => path.with_extension(""),
        _ => path.to_path_buf(),
    };
    let name = shown
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    let mime_type = match (locked, target.as_ref()) {
        (Some(Locked::File), _) => named_mime_type(&name),
        (None, Some(target)) if is_file => mime_type(path, &name, target),
        _ => None,
    };

    Ok(FileEntry {
        locked,
        writable: is_dir && writable(path),
        is_hidden: name.starts_with('.'),
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir,
        is_file,
        size: target.as_ref().map_or(0, fs::Metadata::len),
        modified: metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(SystemTime::UNIX_EPOCH).ok())
            .filter(|duration| !duration.is_zero())
            .map(|duration| duration.as_secs() as i64),
        mime_type,
        extension: is_file
            .then(|| {
                shown
                    .extension()
                    .map(|ext| ext.to_string_lossy().into_owned())
            })
            .flatten(),
    })
}

const PDF_MAGIC: &[u8; 5] = b"%PDF-";

pub fn is_pdf(path: &str) -> bool {
    let mut magic = [0_u8; PDF_MAGIC.len()];
    fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut magic))
        .is_ok()
        && magic == *PDF_MAGIC
}

const SUFFIX_TYPES: [(&str, &str); 2] = [("mdx", "text/markdown"), ("otf", "font/otf")];

static SUFFIX_MIME_TYPES: Mutex<Option<FxHashMap<String, Option<Arc<str>>>>> = Mutex::new(None);

const REMEMBERED_SNIFFS: usize = 20_000;

struct Sniffed {
    modified: Option<SystemTime>,
    size: u64,
    mime: Option<&'static str>,
}

static SNIFFED: Mutex<Option<FxHashMap<PathBuf, Sniffed>>> = Mutex::new(None);

fn mime_type(path: &Path, name: &str, metadata: &fs::Metadata) -> Option<String> {
    named_mime_type(name).or_else(|| remembered_sniff(path, metadata).map(str::to_owned))
}

pub fn named_mime_type(name: &str) -> Option<String> {
    let suffix = name
        .char_indices()
        .skip(1)
        .find(|&(_, character)| character == '.')
        .map(|(dot, _)| &name[dot + 1..])?;
    suffix_mime_type(suffix).map(|mime| mime.to_string())
}

fn remembered_sniff(path: &Path, metadata: &fs::Metadata) -> Option<&'static str> {
    let location = path.to_string_lossy();
    if cloud::is_cloud(&location) || network::is_remote(&location) {
        return None;
    }
    let (modified, size) = (metadata.modified().ok(), metadata.len());
    if let Some(sniffed) = SNIFFED.lock().as_ref().and_then(|known| known.get(path))
        && sniffed.modified == modified
        && sniffed.size == size
    {
        return sniffed.mime;
    }
    let mime = sniffed_mime_type(path);
    let mut known = SNIFFED.lock();
    let known = known.get_or_insert_with(FxHashMap::default);
    if known.len() >= REMEMBERED_SNIFFS {
        known.clear();
    }
    known.insert(
        path.to_path_buf(),
        Sniffed {
            modified,
            size,
            mime,
        },
    );
    mime
}

fn suffix_mime_type(suffix: &str) -> Option<Arc<str>> {
    let mut known = SUFFIX_MIME_TYPES.lock();
    let known = known.get_or_insert_with(FxHashMap::default);
    if let Some(mime) = known.get(suffix) {
        return mime.clone();
    }
    let mime = guessed_mime_type(suffix);
    known.insert(suffix.to_owned(), mime.clone());
    mime
}

fn guessed_mime_type(suffix: &str) -> Option<Arc<str>> {
    if let Some((_, mime)) = SUFFIX_TYPES
        .iter()
        .find(|(known, _)| known.eq_ignore_ascii_case(suffix))
    {
        return Some(Arc::from(*mime));
    }
    let (content_type, _) = gio::content_type_guess(Some(format!("file.{suffix}")), None);
    if gio::content_type_is_unknown(&content_type) {
        return None;
    }
    gio::content_type_get_mime_type(&content_type).map(|mime| Arc::from(mime.as_str()))
}

fn sniffed_mime_type(path: &Path) -> Option<&'static str> {
    let mut bytes = [0_u8; 512];
    let read = fs::File::open(path).ok()?.read(&mut bytes).ok()?;
    let bytes = &bytes[..read];
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        Some("image/jpeg")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.starts_with(b"BM") {
        Some("image/bmp")
    } else if bytes.starts_with(&[0, 0, 1, 0]) {
        Some("image/vnd.microsoft.icon")
    } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.starts_with(b"\x7fELF") {
        Some("application/x-executable")
    } else if bytes.contains(&0) {
        None
    } else {
        let text = std::str::from_utf8(bytes).ok()?;
        Some(if text.trim_start().starts_with("<svg") {
            "image/svg+xml"
        } else {
            "text/plain"
        })
    }
}
