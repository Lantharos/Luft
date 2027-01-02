use adler::Type;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::projects::Platform;
use crate::text::{Block, markdown};

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum ReleaseStatus {
    Uploading,
    Checking,
    Failed,
    InReview,
    ChangesRequested,
    Rejected,
    RollingOut,
    Live,
    Withdrawn,
    Pulled,
}

/// Who uploaded a release.
#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum ReleaseOrigin {
    /// A workflow the project trusts.
    Oidc,
    Manual,
}

#[derive(Serialize, Deserialize, Type)]
pub struct ReleaseSummary {
    id: String,
    version: String,
    channel: String,
    origin: ReleaseOrigin,
    /// The channel it was on first.
    promoted_from: Option<String>,
    status: ReleaseStatus,
    rollout_percent: f64,
    rollout_paused: bool,
    created_at: String,
    approved_at: Option<String>,
    approved_by: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum CheckName {
    Namespace,
    Version,
    Platforms,
    Files,
    Attestation,
    Listing,
    Permissions,
    Impersonation,
    Extension,
    Malware,
    Inspection,
    Diff,
    Licence,
    #[serde(other)]
    Other,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum CheckStatus {
    Passed,
    Warning,
    Failed,
}

/// Something the store looked at in a release.
#[derive(Serialize, Type)]
pub struct Check {
    name: CheckName,
    status: CheckStatus,
    summary: String,
    /// What it found, by what that is.
    facts: Vec<(String, String)>,
    /// What it found, when that's more than a few facts.
    raw: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Artifact {
    part: Option<String>,
    platform: Platform,
    name: String,
    size: f64,
}

/// What someone at the store said about a release, or nothing while it waits for that.
#[derive(Serialize, Type)]
pub struct Review {
    decision: Option<String>,
    reason: Option<String>,
}

#[derive(Serialize, Type)]
pub struct Release {
    #[serde(flatten)]
    summary: ReleaseSummary,
    notes: Vec<Block>,
    commit: Option<String>,
    /// The page of the workflow that built it.
    run_url: Option<String>,
    /// Whether it asks for more than the one before.
    permissions_widened: bool,
    /// Whether one can ask for the extension to run inside Luft.
    requestable: bool,
    artifacts: Vec<Artifact>,
    checks: Vec<Check>,
    reviews: Vec<Review>,
    /// What happens next, in words.
    next: Option<String>,
}

#[derive(Deserialize)]
struct SentCheck {
    name: CheckName,
    status: CheckStatus,
    summary: String,
    #[serde(default)]
    detail: Value,
}

#[derive(Deserialize)]
struct Shell {
    requestable: bool,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Step {
    Review {
        decision: Option<String>,
        reason: Option<String>,
    },
    #[serde(other)]
    Other,
}

/// A release as the store sends it.
#[derive(Deserialize)]
pub struct Sent {
    #[serde(flatten)]
    summary: ReleaseSummary,
    notes: String,
    commit: Option<String>,
    run_url: Option<String>,
    permissions_widened: bool,
    shell: Option<Shell>,
    artifacts: Vec<Artifact>,
    checks: Vec<SentCheck>,
    timeline: Vec<Step>,
    next: Option<String>,
}

impl From<Sent> for Release {
    fn from(sent: Sent) -> Self {
        Self {
            summary: sent.summary,
            notes: markdown(&sent.notes),
            commit: sent.commit,
            run_url: sent.run_url,
            permissions_widened: sent.permissions_widened,
            requestable: sent.shell.is_some_and(|shell| shell.requestable),
            artifacts: sent.artifacts,
            checks: sent.checks.into_iter().map(Check::from).collect(),
            reviews: sent
                .timeline
                .into_iter()
                .filter_map(|step| match step {
                    Step::Review { decision, reason } => Some(Review { decision, reason }),
                    Step::Other => None,
                })
                .collect(),
            next: sent.next,
        }
    }
}

impl From<SentCheck> for Check {
    fn from(sent: SentCheck) -> Self {
        let facts = facts(&sent.detail);
        let raw = (facts.is_none() && !sent.detail.is_null()).then(|| format!("{:#}", sent.detail));
        Self {
            name: sent.name,
            status: sent.status,
            summary: sent.summary,
            facts: facts.unwrap_or_default(),
            raw,
        }
    }
}

fn plain(value: &Value) -> Option<String> {
    match value {
        Value::Null => Some(String::new()),
        Value::String(text) => Some(text.clone()),
        Value::Bool(_) | Value::Number(_) => Some(value.to_string()),
        Value::Array(_) | Value::Object(_) => None,
    }
}

/// What a check found as a list, such as `Declared in` and `App.toml`.
fn facts(detail: &Value) -> Option<Vec<(String, String)>> {
    let named = |key: &str| {
        let words = key.replace('_', " ");
        let mut letters = words.chars();
        let first = letters.next().into_iter().flat_map(char::to_uppercase);
        first.chain(letters).collect()
    };
    detail
        .as_object()?
        .iter()
        .map(|(key, value)| {
            let value = match value {
                Value::Array(items) => {
                    let items: Option<Vec<_>> = items.iter().map(plain).collect();
                    items?.join(", ")
                }
                value => plain(value)?,
            };
            Some((named(key), value))
        })
        .collect()
}

/// How often something was installed and updated.
#[derive(Serialize, Deserialize, Type)]
pub struct Counts {
    installs: u32,
    updates: u32,
}

#[derive(Serialize, Deserialize, Type)]
pub struct DayCounts {
    day: String,
    #[serde(flatten)]
    counts: Counts,
}

#[derive(Serialize, Deserialize, Type)]
pub struct VersionCounts {
    version: String,
    #[serde(flatten)]
    counts: Counts,
}

#[derive(Serialize, Deserialize, Type)]
pub struct PlatformCounts {
    platform: Platform,
    #[serde(flatten)]
    counts: Counts,
}

/// Which program downloaded something.
#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum DownloadSource {
    App,
    Cli,
    Sabine,
    Other,
}

#[derive(Serialize, Deserialize, Type)]
pub struct SourceCounts {
    source: DownloadSource,
    #[serde(flatten)]
    counts: Counts,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Stats {
    days: Vec<DayCounts>,
    versions: Vec<VersionCounts>,
    platforms: Vec<PlatformCounts>,
    sources: Vec<SourceCounts>,
    total: Counts,
}
