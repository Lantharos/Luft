use luft_disks::systems::{self, Kind, Role};
use serde::Serialize;

use super::launch_disks;

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct OtherSystem {
    id: String,
    kind: Kind,
    name: String,
    size: u64,
}

pub async fn list() -> Result<Vec<OtherSystem>, String> {
    Ok(systems::find()
        .await?
        .into_iter()
        .filter(|system| system.parts.iter().any(|part| part.role == Role::System))
        .map(|system| OtherSystem {
            id: system.id,
            kind: system.kind,
            name: system.name,
            size: system.size,
        })
        .collect())
}

/// Opens Disks where the system can be removed.
pub fn remove(id: &str, token: Option<&str>) -> Result<(), String> {
    launch_disks(&format!("disks-system://{id}"), token)
}
