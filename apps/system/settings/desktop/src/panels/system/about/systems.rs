pub use luft_disks::systems::measure_old_system;
use luft_disks::systems::{self, Kept, Kind, Role};
use serde::{Deserialize, Serialize};
use specta::Type;

use super::launch_disks;

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OtherSystem {
    id: String,
    kind: Kind,
    name: String,
    size: Option<u64>,
}

#[derive(Deserialize, Type)]
pub struct Removal {
    id: String,
    token: Option<String>,
}

pub async fn list() -> Result<Vec<OtherSystem>, String> {
    Ok(systems::find()
        .await?
        .into_iter()
        .filter(|system| {
            system.kind == Kind::OldSystem
                || system.parts.iter().any(|part| part.role == Role::System)
        })
        .map(|system| OtherSystem {
            id: system.id,
            kind: system.kind,
            name: system.name,
            size: match system.kept {
                Some(Kept { size: None }) => None,
                _ => Some(system.size),
            },
        })
        .collect())
}

pub fn remove(Removal { id, token }: Removal) -> Result<(), String> {
    launch_disks(&format!("disks-system://{id}"), token.as_deref())
}
