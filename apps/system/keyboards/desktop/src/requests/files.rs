use std::path::PathBuf;

use luft_app::portal::{self, FileChooser, Filter};

/// Asks for a file to import, which is nothing when the person changes their mind.
pub async fn choose(title: &str, name: &str, patterns: &[&str]) -> Result<Option<PathBuf>, String> {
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

/// Saves something where the person says, and tells whether they did.
pub async fn save(title: &str, name: &str, contents: Vec<u8>) -> Result<bool, String> {
    let chosen = FileChooser {
        title,
        current_name: Some(name),
        ..FileChooser::default()
    }
    .save()
    .await?;
    let Some(path) = chosen.as_deref().and_then(portal::uri_path) else {
        return Ok(false);
    };
    tokio::task::spawn_blocking(move || std::fs::write(path, contents))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())?;
    Ok(true)
}
