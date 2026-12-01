use anyhow::Result;
use luft_policy::Policy;

use crate::run;

/// Sets the time zone and the computer's language the policy decides; polkit keeps anyone else
/// from changing them.
pub fn apply(policy: &Policy) -> Result<()> {
    let region = &policy.region;
    if let Some(zone) = &region.time_zone {
        run("timedatectl", &["set-timezone", zone])?;
    }
    if let Some(language) = &region.language {
        run("localectl", &["set-locale", &format!("LANG={language}")])?;
    }
    Ok(())
}
