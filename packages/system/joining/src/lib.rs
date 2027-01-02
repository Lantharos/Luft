mod member;
mod sticks;

pub use member::{Join, Leave, Member, current, join, leave};
pub use sticks::{find as on_sticks, watch};

use luft_organization::Enrollment;
use luft_policy::Policy;
use serde::{Deserialize, Serialize};
use specta::Type;

/// An organization's enrollment file, checked, with what its policy decides.
#[derive(Serialize, Clone, PartialEq, Type)]
#[serde(rename_all = "camelCase")]
pub struct Joining {
    pub name: String,
    pub address: String,
    pub key: String,
    pub policy: Policy,
    pub text: String,
}

impl From<Enrollment> for Joining {
    fn from(enrollment: Enrollment) -> Self {
        Self {
            name: enrollment.name.clone(),
            address: enrollment.address.clone(),
            key: enrollment.key.id(),
            policy: enrollment.decided(),
            text: enrollment.text,
        }
    }
}

/// What a plugged-in stick holds: an organization's enrollment file, or one that can't be
/// used, and why.
#[derive(Serialize, Clone, PartialEq, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Stick {
    Valid(Box<Joining>),
    Invalid { problem: String },
}

#[derive(Deserialize, Type)]
pub struct Code {
    pub code: String,
}

pub async fn from_code(Code { code }: Code) -> Result<Joining, String> {
    let address = luft_organization::address(&code).map_err(|error| error.to_string())?;
    tokio::task::spawn_blocking(move || {
        let text = luft_organization::fetch(&address)?;
        Enrollment::read(&text)
    })
    .await
    .map_err(|error| error.to_string())?
    .map(Joining::from)
    .map_err(|error| error.to_string())
}
