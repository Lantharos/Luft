use adler::Type;
use serde::{Deserialize, Serialize};

/// The start of the app ids a publisher may use.
#[derive(Serialize, Deserialize, Type)]
pub struct Namespace {
    prefix: String,
    verified: bool,
    verified_at: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum VerificationStatus {
    Draft,
    Open,
    MoreRequested,
    Approved,
    Rejected,
    Revoked,
}

#[derive(Serialize, Deserialize, Type)]
pub struct VerifiedDomain {
    name: String,
    proof: Option<String>,
}

/// What a publisher handed in to be verified.
#[derive(Serialize, Deserialize, Type)]
pub struct VerificationRequest {
    status: VerificationStatus,
    legal_name: String,
    domains: Vec<VerifiedDomain>,
    /// Why it was decided the way it was.
    reason: Option<String>,
    decided_at: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Verification {
    verified: bool,
    current: Option<VerificationRequest>,
}
