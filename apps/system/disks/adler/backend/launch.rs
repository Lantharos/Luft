use std::path::PathBuf;

use adler::command;
use disks_lib::Opened;

/// What the files and links that Disks was opened with are about.
#[command]
pub async fn opened_with(files: Vec<PathBuf>, links: Vec<String>) -> Result<Opened, String> {
    disks_lib::opened_with(&files, &links).await
}
