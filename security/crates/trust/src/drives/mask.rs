use std::path::Path;

use anyhow::{Result, ensure};

use crate::paths;
use crate::system::host::uuid;

const FOLDER: &str = "/run/trustd/decrypting";

pub fn mask(partuuid: &str, uuid: &str) -> Result<()> {
    ensure!(
        uuid::is_partuuid(partuuid) && uuid::is_uuid(uuid),
        "A disk can only be hidden by its plain IDs"
    );
    std::fs::create_dir_all(FOLDER)?;
    paths::write_private(&Path::new(FOLDER).join(partuuid), uuid.as_bytes())?;
    Ok(())
}

/// The partitions that are hidden, by the identifier their encryption had.
pub fn masked() -> Vec<String> {
    std::fs::read_dir(FOLDER)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| std::fs::read_to_string(entry.path()).ok())
        .filter(|uuid| uuid::is_uuid(uuid))
        .collect()
}

pub fn unmask(partuuid: &str) {
    let _ = std::fs::remove_file(Path::new(FOLDER).join(partuuid));
    let _ = std::fs::remove_dir(FOLDER);
}
