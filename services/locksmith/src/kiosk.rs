use std::process::Command;

use anyhow::Result;
use luft_policy::{Policy, Shown};
use serde_json::json;

use crate::{replace, run};

const SERVICE: &str = "luft-kiosk.service";
const RESET: &str = "luft-kiosk-reset";
const BROWSER: &str = "/run/luft/policy/browser.json";

/// Starts the service that looks after kiosk and one-app sessions while the policy has any,
/// and the nightly reset at the time the policy sets.
pub fn apply(policy: &Policy) -> Result<()> {
    if policy.kiosk.running().is_some() || !policy.one_app.accounts.is_empty() {
        run("systemctl", &["start", "--no-block", SERVICE])?;
    }
    let _ = Command::new("systemctl")
        .args(["stop", &format!("{RESET}.timer")])
        .status();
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
    replace(BROWSER, &browser(policy).to_string())
}

/// The browser's own policy: on a web kiosk, only the kiosk's site and nothing to download or
/// look into, and nothing otherwise.
fn browser(policy: &Policy) -> serde_json::Value {
    match policy.kiosk.running() {
        Some((_, Shown::Site(site))) => json!({
            "URLBlocklist": ["*"],
            "URLAllowlist": [site],
            "DownloadRestrictions": 3,
            "DeveloperToolsAvailability": 2,
            "BrowserSignin": 0,
            "PasswordManagerEnabled": false,
        }),
        _ => json!({}),
    }
}

#[cfg(test)]
mod tests {
    use luft_policy::KioskPolicy;

    use super::*;

    #[test]
    fn only_a_web_kiosk_limits_the_browser() {
        assert_eq!(browser(&Policy::default()), json!({}));
        let policy = Policy {
            kiosk: KioskPolicy {
                account: Some("kiosk".into()),
                site: Some("https://intranet.example".into()),
                ..KioskPolicy::default()
            },
            ..Policy::default()
        };
        assert_eq!(
            browser(&policy)["URLAllowlist"],
            json!(["https://intranet.example"])
        );
    }
}
