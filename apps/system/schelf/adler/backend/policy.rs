use adler::{App, Topic, Type};
use luft_policy::{Follow, Policy};
use serde::Serialize;

use super::queue::plans::Plans;

/// What the organization lets people do here.
#[derive(Serialize, Type, Clone, PartialEq)]
pub struct Rules {
    /// Change how apps start and where their windows go.
    pub desktop: bool,
    /// Install apps from files.
    pub downloaded: bool,
    /// Add sources of system packages.
    pub sources: bool,
    /// The plans it doesn't allow.
    pub blocked: Vec<String>,
}

pub static POLICY: Topic<Rules> = Topic::new("policy").from_setup();

pub fn start(app: &App) {
    let plans = app.manage(Plans::new(app.clone(), Policy::load()));
    adler::spawn(async move {
        if let Err(error) = follow(&plans).await {
            eprintln!("Schelf stopped following the policy: {error}");
        }
    });
}

async fn follow(plans: &Plans) -> std::io::Result<()> {
    let mut policy = Follow::start()?;
    loop {
        plans.adopt(policy.current().clone());
        policy.changed().await?;
    }
}

/// Whether the person may change how apps start and where their windows go.
pub fn desktop_allowed(policy: &Policy) -> bool {
    let pages = &policy.settings.hidden;
    !pages.iter().any(|page| page == "apps" || page == "windows")
}
