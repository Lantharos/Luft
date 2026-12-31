use std::collections::HashMap;
use std::sync::Arc;

use super::{files::Parcel, operations::Jobs, state::Store};
use crate::Sender;
use luft_policy::{Follow, Policy};
use serde_json::json;
use tokio::task::JoinHandle;

pub struct Following(JoinHandle<()>);

impl Drop for Following {
    fn drop(&mut self) {
        self.0.abort();
    }
}

pub fn follow(store: Arc<Store>) -> Following {
    Following(luft_dbus::runtime::spawn(async move {
        if let Err(error) = observe(&store).await {
            eprintln!("Schelf stopped following the policy: {error}");
        }
    }))
}

async fn observe(store: &Store) -> std::io::Result<()> {
    let mut policy = Follow::start()?;
    loop {
        store.change_policy(policy.current().clone());
        policy.changed().await?;
    }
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
