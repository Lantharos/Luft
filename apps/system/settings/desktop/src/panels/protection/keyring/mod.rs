pub mod bus;
pub mod snapshot;
pub mod watch;

use luft_i18n::t;
use serde::{Deserialize, Serialize};
use zbus::DynamicType;

use bus::{ACCESS, Problem, SSH, STATUS};
use snapshot::Access;

use crate::L10N;

#[derive(Deserialize, specta::Type)]
#[serde(rename_all = "lowercase")]
pub enum NewKey {
    Ed25519,
    #[serde(rename = "mldsa44-ed25519")]
    MlDsa44Ed25519,
    Chip,
}

impl NewKey {
    fn kind(&self) -> &'static str {
        match self {
            Self::Ed25519 => "ed25519",
            Self::MlDsa44Ed25519 => "mldsa44-ed25519",
            Self::Chip => "chip",
        }
    }
}

pub async fn access() -> Result<Option<Access>, String> {
    Ok(bus::optional(snapshot::access().await)?)
}

pub async fn reseal() -> Result<(), String> {
    bus::call(STATUS, "Reseal", &())
        .await
        .map_err(|problem| match problem {
            Problem::Failed(_) => t!(L10N, "desktop-keyring-reseal-failed"),
            problem => problem.into(),
        })
}

pub async fn confirmed<B: Serialize + DynamicType>(method: &str, body: &B) -> Result<bool, String> {
    match bus::call::<_, ()>(ACCESS, method, body).await {
        Ok(()) => Ok(true),
        Err(Problem::Denied) => Ok(false),
        Err(problem) => Err(problem.into()),
    }
}

pub async fn set_confirm(fingerprint: &str, confirm: bool) -> Result<(), String> {
    Ok(bus::call(SSH, "SetConfirm", &(fingerprint, confirm)).await?)
}

pub async fn generate(name: &str, kind: NewKey) -> Result<String, String> {
    Ok(bus::call::<_, String>(SSH, "Generate", &(name, kind.kind())).await?)
}
