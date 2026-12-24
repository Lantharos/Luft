use std::path::Path;

use anyhow::Result;
use luft_policy::Policy;

use crate::run;

const SERVICE: &str = "luft-kiosk.service";
const RESET: &str = "luft-kiosk-reset";

/// Starts the service that looks after kiosk and one-app sessions while the policy has any,
/// and the nightly reset at the time the policy sets.
pub fn apply(policy: &Policy) -> Result<()> {
    if policy.kiosk.running().is_some() || !policy.one_app.accounts.is_empty() {
        run("systemctl", &["start", "--no-block", SERVICE])?;
    }
    let timer = format!("{RESET}.timer");
    if Path::new("/run/systemd/transient")
        .join(&timer)
        .try_exists()?
    {
        run("systemctl", &["stop", &timer])?;
    }
    if let (Some(_), Some(time)) = (policy.kiosk.running(), &policy.kiosk.reset_at) {
        let (hour, minute) = time.hour_and_minute();
        run(
            "systemd-run",
            &[
                &format!("--unit={RESET}"),
                "--description=Start the kiosk over clean",
                &format!("--on-calendar=*-*-* {hour:02}:{minute:02}:00"),
                "busctl",
                "call",
                "com.lantharos.Kiosk1",
                "/com/lantharos/Kiosk1",
                "com.lantharos.Kiosk1",
                "Restart",
            ],
        )?;
    }
    Ok(())
}
