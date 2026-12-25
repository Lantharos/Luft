pub mod bus;
mod jobs;

use serde::{Deserialize, Serialize};
use specta::Type;

pub use jobs::{Action, Job};

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "camelCase")]
pub enum OperationState {
    Queued,
    Running,
    Failed,
}

impl OperationState {
    pub fn name(self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Running => "running",
            Self::Failed => "failed",
        }
    }
}

/// How an operation ended.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Done,
    Failed,
    Cancelled,
}

impl Outcome {
    pub fn name(self) -> &'static str {
        match self {
            Self::Done => "done",
            Self::Failed => "failed",
            Self::Cancelled => "cancelled",
        }
    }
}

#[derive(Deserialize, Serialize, Type)]
pub struct Request {
    pub key: String,
    pub title: String,
    pub job: Job,
    #[serde(default)]
    pub members: Vec<String>,
}
