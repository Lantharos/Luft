use std::fs;
use std::path::Path;
use std::sync::Arc;

use luft_i18n::t;
use parking_lot::Mutex;
use rustc_hash::FxHashMap;

use super::privileged::{self, is_permission_error};
use crate::l10n::L10N;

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

fn folder_exists(path: &Path) -> String {
    t!(
        L10N,
        "rover-files-folder-exists",
        path = path.display().to_string()
    )
}

const SUFFIX_TYPES: [(&str, &str); 2] = [("mdx", "text/markdown"), ("otf", "font/otf")];

static SUFFIX_MIME_TYPES: Mutex<Option<FxHashMap<String, Option<Arc<str>>>>> = Mutex::new(None);

pub fn named_mime_type(name: &str) -> Option<String> {
    let suffix = name
        .char_indices()
        .skip(1)
        .find(|&(_, character)| character == '.')
        .map(|(dot, _)| &name[dot + 1..])?;
    suffix_mime_type(suffix).map(|mime| mime.to_string())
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
