use std::path::PathBuf;

use anyhow::Result;
use luft_organization::{Enrollment, Membership, Root};

use super::deployment::Deployment;

/// Joins the organization in the new system, as its organization service would.
pub fn join(deployment: &Deployment, enrollment: &Enrollment) -> Result<()> {
    let root = Root {
        state: deployment.var("lib/luft-organization"),
        policy: deployment.etc("luft/policy.d"),
    };
    Membership::at(root.clone())
        .join(enrollment.clone())
        .map_err(anyhow::Error::msg)?;
    let written: Vec<PathBuf> = root
        .files()
        .into_iter()
        .filter(|path| path.exists())
        .collect();
    deployment.relabel(&written)
}
