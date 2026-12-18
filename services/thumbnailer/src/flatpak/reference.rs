use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use luft_software::apps::appimage::{Icon, IconSize};

const GROUP: &str = "[Flatpak Ref]";
const SYSTEM_INSTALLATION: &str = "/var/lib/flatpak";
const ICON_FOLDERS: [&str; 2] = ["128x128", "64x64"];
const MAX_REF_BYTES: u64 = 64 * 1024;
const MAX_ICON_BYTES: u64 = 4 * 1024 * 1024;

pub fn is_reference(head: &[u8]) -> bool {
    head.windows(GROUP.len())
        .any(|window| window == GROUP.as_bytes())
}

fn app_id(text: &str) -> Option<&str> {
    text.lines()
        .map(str::trim)
        .skip_while(|line| *line != GROUP)
        .skip(1)
        .take_while(|line| !line.starts_with('['))
        .find_map(|line| line.strip_prefix("Name="))
        .map(str::trim)
        .filter(|id| {
            !id.is_empty()
                && !id.starts_with('.')
                && id
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || "._-".contains(character))
        })
}

fn installation(variable: &str, fallback: Option<PathBuf>) -> Option<PathBuf> {
    std::env::var_os(variable)
        .filter(|path| !path.is_empty())
        .map(PathBuf::from)
        .or(fallback)
}

fn appstream_icons() -> impl Iterator<Item = PathBuf> {
    [
        installation(
            "FLATPAK_USER_DIR",
            dirs::data_dir().map(|data| data.join("flatpak")),
        ),
        installation(
            "FLATPAK_SYSTEM_DIR",
            Some(PathBuf::from(SYSTEM_INSTALLATION)),
        ),
    ]
    .into_iter()
    .flatten()
    .filter_map(|installation| fs::read_dir(installation.join("appstream")).ok())
    .flatten()
    .flatten()
    .map(|remote| {
        remote
            .path()
            .join(std::env::consts::ARCH)
            .join("active/icons")
    })
}

fn read_bounded(path: &Path, limit: u64) -> Result<Vec<u8>, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let meta = file.metadata().map_err(|error| error.to_string())?;
    if !meta.is_file() || meta.len() > limit {
        return Err("File is not a readable regular file within size limits".into());
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    file.take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() as u64 > limit {
        return Err("File exceeds size limit".into());
    }
    Ok(bytes)
}

fn icon_at(path: &Path) -> Option<Icon> {
    let bytes = read_bounded(path, MAX_ICON_BYTES).ok()?;
    Some(Icon {
        size: IconSize::of_png(&bytes)?,
        bytes,
        extension: "png",
    })
}

pub fn icons(path: &Path) -> Result<Vec<Icon>, String> {
    let bytes = read_bounded(path, MAX_REF_BYTES)?;
    let text = String::from_utf8(bytes).map_err(|error| error.to_string())?;
    let id = app_id(&text).ok_or("This Flatpak reference doesn't name an app")?;
    let file = format!("{id}.png");
    Ok(appstream_icons()
        .flat_map(|icons| ICON_FOLDERS.map(|folder| icons.join(folder).join(&file)))
        .filter_map(|path| icon_at(&path))
        .collect())
}
