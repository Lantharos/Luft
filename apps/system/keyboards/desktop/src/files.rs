use std::path::PathBuf;

use luft_app::portal::{self, FileChooser, Filter};
use luft_i18n::t;

use crate::l10n::L10N;

const LAYOUTS: [&str; 1] = ["*"];
const METHODS: [&str; 3] = ["*.toml", "*.mim", "*.txt"];

/// Something to save as a file of its own.
pub struct Export {
    pub(crate) name: String,
    pub(crate) contents: Vec<u8>,
}

async fn choose(title: &str, name: &str, patterns: &[&str]) -> Result<Option<PathBuf>, String> {
    let filter = Filter {
        name,
        patterns: patterns
            .iter()
            .map(|pattern| (*pattern).to_owned())
            .collect(),
    };
    let chosen = portal::open_file(title, filter).await?;
    Ok(chosen.as_deref().and_then(portal::uri_path))
}

/// Asks for a layout to import, which is nothing when the person changes their mind.
pub async fn choose_layout() -> Result<Option<PathBuf>, String> {
    let title = t!(L10N, "keyboards-layout-import");
    choose(&title, &t!(L10N, "keyboards-layout-files"), &LAYOUTS).await
}

/// Asks for an input method to import, which is nothing when the person changes their mind.
pub async fn choose_method() -> Result<Option<PathBuf>, String> {
    let title = t!(L10N, "keyboards-method-import");
    choose(&title, &t!(L10N, "keyboards-method-files"), &METHODS).await
}

impl Export {
    async fn save(self, title: &str) -> Result<bool, String> {
        let chosen = FileChooser {
            title,
            current_name: Some(&self.name),
            ..FileChooser::default()
        }
        .save()
        .await?;
        let Some(path) = chosen.as_deref().and_then(portal::uri_path) else {
            return Ok(false);
        };
        tokio::task::spawn_blocking(move || std::fs::write(path, self.contents))
            .await
            .map_err(|error| error.to_string())?
            .map_err(|error| error.to_string())?;
        Ok(true)
    }

    /// Saves a layout where the person says, and tells whether they did.
    pub async fn save_layout(self) -> Result<bool, String> {
        self.save(&t!(L10N, "keyboards-layout-export")).await
    }

    /// Saves an input method where the person says, and tells whether they did.
    pub async fn save_method(self) -> Result<bool, String> {
        self.save(&t!(L10N, "keyboards-method-export")).await
    }
}
