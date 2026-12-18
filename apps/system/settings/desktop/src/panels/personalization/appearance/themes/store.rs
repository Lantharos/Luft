use std::fs;
use std::path::{Path, PathBuf};

use gio::glib;
use luft_app::folders;
use luft_i18n::t;
use serde::{Deserialize, Serialize};

use super::files::failed;
use super::settings::Values;
use crate::L10N;

pub const THEME_FILE: &str = "theme.json";
const FIRST_BUILT_IN: &str = "luft";
const APPLIED: &str = ".applied";

#[derive(Serialize, Deserialize)]
pub struct ThemeFile {
    pub name: String,
    #[serde(default)]
    pub settings: Values,
}

pub struct Stored {
    pub id: String,
    pub name: String,
    pub user: bool,
    pub folder: PathBuf,
    pub settings: Values,
}

pub struct Folders {
    pub built_in: Vec<PathBuf>,
    pub user: PathBuf,
    pub state: PathBuf,
    pub wallpapers: PathBuf,
}

impl Folders {
    pub fn system() -> Self {
        let mut built_in: Vec<PathBuf> = Vec::new();
        for folder in glib::system_data_dirs()
            .into_iter()
            .map(|data| data.join("luft/themes"))
        {
            if !built_in.contains(&folder) {
                built_in.push(folder);
            }
        }
        let user = glib::user_data_dir().join("luft/themes");
        Self {
            built_in,
            state: user.join(APPLIED),
            user,
            wallpapers: folders::wallpapers(),
        }
    }

    pub fn all(&self) -> Vec<Stored> {
        let mut user: Vec<Stored> = themes_in(&self.user, true).collect();
        user.sort_by_cached_key(|theme| theme.name.to_lowercase());
        let mut built_in: Vec<Stored> = Vec::new();
        for theme in self
            .built_in
            .iter()
            .flat_map(|folder| themes_in(folder, false))
        {
            if !built_in.iter().any(|known| known.id == theme.id) {
                built_in.push(theme);
            }
        }
        built_in
            .sort_by_cached_key(|theme| (theme.id != FIRST_BUILT_IN, theme.name.to_lowercase()));
        user.into_iter().chain(built_in).collect()
    }

    pub fn find(&self, id: &str) -> Result<Stored, String> {
        if id.starts_with('.') || id.is_empty() || id.contains('/') {
            return Err(t!(L10N, "desktop-themes-missing"));
        }
        let user = std::iter::once((&self.user, true));
        user.chain(self.built_in.iter().map(|folder| (folder, false)))
            .find_map(|(folder, user)| stored(&folder.join(id), user))
            .ok_or_else(|| t!(L10N, "desktop-themes-missing"))
    }

    pub fn user_theme(&self, id: &str) -> Result<Stored, String> {
        self.find(id)
            .ok()
            .filter(|theme| theme.user)
            .ok_or_else(|| t!(L10N, "desktop-themes-not-yours"))
    }

    pub fn free_id(&self, name: &str) -> String {
        let slug = slug(name);
        let taken = |id: &str| {
            self.user.join(id).exists()
                || self.built_in.iter().any(|folder| folder.join(id).exists())
        };
        (1..)
            .map(|copy| match copy {
                1 => slug.clone(),
                _ => format!("{slug}-{copy}"),
            })
            .find(|id| !taken(id))
            .unwrap_or(slug)
    }

    pub fn staging(&self) -> Result<tempfile::TempDir, String> {
        fs::create_dir_all(&self.user).map_err(failed)?;
        tempfile::Builder::new()
            .prefix(".incoming")
            .tempdir_in(&self.user)
            .map_err(failed)
    }

    pub fn settle(&self, staging: tempfile::TempDir, id: &str) -> Result<(), String> {
        let target = self.user.join(id);
        let staged = staging.keep();
        if target.exists() {
            let old = self.staging()?;
            fs::rename(&target, old.path().join(id)).map_err(failed)?;
        }
        fs::rename(staged, target).map_err(failed)
    }

    pub fn applied(&self) -> Option<String> {
        fs::read_to_string(&self.state)
            .ok()
            .map(|id| id.trim().to_owned())
            .filter(|id| self.find(id).is_ok())
    }

    pub fn set_applied(&self, id: Option<&str>) -> Result<(), String> {
        match id {
            Some(id) => {
                if let Some(folder) = self.state.parent() {
                    fs::create_dir_all(folder).map_err(failed)?;
                }
                fs::write(&self.state, id).map_err(failed)
            }
            None if self.state.exists() => fs::remove_file(&self.state).map_err(failed),
            None => Ok(()),
        }
    }
}

pub fn read(folder: &Path) -> Result<ThemeFile, String> {
    let file = folder.join(THEME_FILE);
    let metadata = file.symlink_metadata().map_err(failed)?;
    if !metadata.is_file() || metadata.len() > 1 << 20 {
        return Err(t!(L10N, "desktop-themes-unreadable"));
    }
    let contents = fs::read(file).map_err(failed)?;
    serde_json::from_slice(&contents).map_err(failed)
}

pub fn write(folder: &Path, theme: &ThemeFile) -> Result<(), String> {
    let contents = serde_json::to_vec_pretty(theme).map_err(failed)?;
    fs::write(folder.join(THEME_FILE), contents).map_err(failed)
}

fn stored(folder: &Path, user: bool) -> Option<Stored> {
    if !folder.symlink_metadata().ok()?.is_dir() {
        return None;
    }
    let id = folder.file_name()?.to_string_lossy().into_owned();
    if id.starts_with('.') {
        return None;
    }
    let ThemeFile { name, settings } = read(folder).ok()?;
    Some(Stored {
        id,
        name,
        user,
        folder: folder.to_owned(),
        settings,
    })
}

fn themes_in(folder: &Path, user: bool) -> impl Iterator<Item = Stored> {
    fs::read_dir(folder)
        .into_iter()
        .flat_map(|entries| entries.flatten())
        .filter_map(move |entry| stored(&entry.path(), user))
}

fn slug(name: &str) -> String {
    let ascii = deunicode::deunicode(name).to_lowercase();
    let words: Vec<&str> = ascii
        .split(|character: char| !character.is_ascii_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect();
    if words.is_empty() {
        "theme".to_owned()
    } else {
        words.join("-")
    }
}
