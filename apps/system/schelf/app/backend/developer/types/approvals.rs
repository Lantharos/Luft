use adler::Type;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum ApprovalStatus {
    Pending,
    Done,
    Failed,
    Cancelled,
    Expired,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    Done,
    Failed,
}

/// One of the things an approval does, and how that went.
#[derive(Serialize, Deserialize, Type)]
pub struct Step {
    summary: String,
    outcome: Option<Outcome>,
    detail: Option<String>,
}

/// Something that happens once it's approved on a page in the browser.
#[derive(Serialize, Deserialize, Type)]
pub struct Approval {
    id: String,
    /// The page that approves it.
    url: String,
    status: ApprovalStatus,
    steps: Vec<Step>,
    /// Whether the page asks for a passkey.
    passkey: bool,
}
