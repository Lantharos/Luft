use std::collections::HashMap;

use super::{files::Parcel, operations::Jobs};
use crate::Sender;
use luft_policy::{Follow, Policy};
use serde_json::json;

pub fn watch(changed: impl Fn(Policy) -> bool + Send + 'static) -> tokio::task::JoinHandle<()> {
    luft_dbus::runtime::spawn(async move {
        if let Err(error) = observe(changed).await {
            eprintln!("Schelf stopped following the policy: {error}");
        }
    })
}

async fn observe(changed: impl Fn(Policy) -> bool) -> std::io::Result<()> {
    let mut policy = Follow::start()?;
    while changed(policy.current().clone()) {
        policy.changed().await?;
    }
    Ok(())
}

pub fn desktop_allowed(policy: &Policy) -> bool {
    !policy
        .settings
        .hidden
        .iter()
        .any(|page| matches!(page.as_str(), "apps" | "windows"))
}

pub fn publish(out: &Sender, policy: &Policy, jobs: &Jobs, files: &HashMap<String, Parcel>) {
    let mut blocked: Vec<_> = jobs
        .iter()
        .filter_map(|(key, plan)| (!plan.job.allowed_by(policy)).then_some(key))
        .collect();
    blocked.extend(
        files
            .iter()
            .filter_map(|(key, file)| (!file.allowed(policy)).then_some(key)),
    );
    out.send(
        "schelf.policy",
        &json!({
            "desktop":desktop_allowed(policy),
            "downloaded":policy.apps.downloaded,
            "sources":policy.software.package_sources,
            "blocked":blocked,
        }),
    );
}
