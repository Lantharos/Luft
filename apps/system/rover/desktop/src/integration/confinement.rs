use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use luft_i18n::t;
use luft_policy::{Confined, FilePicker, Policy};

use crate::l10n::L10N;

const DOCUMENTS: &str = "Documents";

/// Where the organization lets this account's apps pick files.
pub enum Confinement {
    Free,
    Documents(PathBuf),
    Nowhere,
}

impl Confinement {
    fn of_this_account() -> Self {
        let policy = Policy::load();
        let account = uzers::get_current_username()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        match policy.confines(&account) {
            None => Self::Free,
            Some(Confined::OneApp(one_app)) if one_app.file_picker == FilePicker::Documents => {
                documents().map_or(Self::Nowhere, Self::Documents)
            }
            Some(_) => Self::Nowhere,
        }
    }

    /// The folder a confined chooser stays inside.
    pub fn root(&self) -> Option<&Path> {
        match self {
            Self::Documents(root) => Some(root),
            Self::Free | Self::Nowhere => None,
        }
    }

    pub fn allows(&self, path: &Path) -> bool {
        match self {
            Self::Free => true,
            Self::Documents(root) => resolved(path).is_some_and(|path| path.starts_with(root)),
            Self::Nowhere => false,
        }
    }
}

pub fn current() -> &'static Confinement {
    static CURRENT: OnceLock<Confinement> = OnceLock::new();
    CURRENT.get_or_init(Confinement::of_this_account)
}

/// Refuses a folder the chooser has to stay out of.
pub fn check(path: &str) -> Result<(), String> {
    if current().allows(Path::new(path)) {
        Ok(())
    } else {
        Err(t!(L10N, "rover-chooser-confined"))
    }
}

/// Whether Rover may show files at all here, rather than only answer choosers.
pub fn browsing_allowed() -> bool {
    matches!(current(), Confinement::Free)
}

fn documents() -> Option<PathBuf> {
    let folder =
        dirs::document_dir().or_else(|| dirs::home_dir().map(|home| home.join(DOCUMENTS)))?;
    fs::create_dir_all(&folder).ok()?;
    fs::canonicalize(folder).ok()
}

/// The path with every link followed, for a file that may not exist yet through its folder.
fn resolved(path: &Path) -> Option<PathBuf> {
    fs::canonicalize(path).ok().or_else(|| {
        let folder = fs::canonicalize(path.parent()?).ok()?;
        Some(folder.join(path.file_name()?))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn documents_allow_only_what_is_inside_them() {
        let home = tempfile::tempdir().unwrap();
        let documents = home.path().join("Documents");
        fs::create_dir(&documents).unwrap();
        std::os::unix::fs::symlink(home.path(), documents.join("escape")).unwrap();
        let confined = Confinement::Documents(fs::canonicalize(&documents).unwrap());
        assert!(confined.allows(&documents.join("letter.txt")));
        assert!(!confined.allows(&documents.join("../secret.txt")));
        assert!(!confined.allows(&documents.join("escape/secret.txt")));
        assert!(!confined.allows(home.path()));
    }
}
