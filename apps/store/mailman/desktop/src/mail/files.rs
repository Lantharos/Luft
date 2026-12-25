use std::io;
use std::path::{Path, PathBuf};

use mail_parser::MessagePart;
use serde::{Deserialize, Serialize};
use specta::Type;

const LONGEST_NAME: usize = 200;

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
pub struct File {
    pub path: String,
    pub name: String,
    pub size: u64,
}

impl File {
    pub fn at(path: &Path) -> Self {
        Self {
            size: std::fs::metadata(path)
                .map(|metadata| metadata.len())
                .unwrap_or(0),
            name: path
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_default(),
            path: path.to_string_lossy().into_owned(),
        }
    }
}

pub fn safe_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|character| match character {
            '/' | '\\' => '_',
            character if character.is_control() => '_',
            character => character,
        })
        .collect();
    let cleaned = cleaned.trim();
    if cleaned.trim_matches('.').is_empty() {
        return "attachment".into();
    }
    cleaned[cleaned.ceil_char_boundary(cleaned.len().saturating_sub(LONGEST_NAME))..].to_owned()
}

pub fn write(folder: &Path, name: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    std::fs::create_dir_all(folder)?;
    let path = folder.join(safe_name(name));
    std::fs::write(&path, bytes)?;
    Ok(path)
}

/// The ending a picture's file needs for its type to be known again later.
pub fn picture_extension(part: &MessagePart) -> Option<String> {
    let kind = part
        .content_type()
        .filter(|kind| kind.ctype().eq_ignore_ascii_case("image"))?;
    let subtype = kind.subtype().unwrap_or_default().to_ascii_lowercase();
    let name = subtype.split('+').next().unwrap_or_default();
    Some(
        name.trim_start_matches("x-")
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect(),
    )
}

pub fn save_part(part: &MessagePart, folder: &Path) -> io::Result<PathBuf> {
    let name = match (part.attachment_name(), picture_extension(part)) {
        (Some(name), _) => name.to_owned(),
        (None, Some(extension)) => format!("picture.{extension}"),
        (None, None) if part.is_message() => "message.eml".to_owned(),
        (None, None) => "attachment".to_owned(),
    };
    write(folder, &name, &part.decoded())
}
