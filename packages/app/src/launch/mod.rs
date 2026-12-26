//! Hands the activation token of the person's action to the app it opens,
//! so that app's window comes to the front.

#[cfg(feature = "launch")]
mod context;
#[cfg(feature = "launch")]
mod start;
#[cfg(feature = "launch")]
mod terminal;

use std::process::Command;

use serde::Deserialize;
use specta::Type;

#[cfg(feature = "launch")]
pub use context::context;
#[cfg(feature = "launch")]
pub use start::{open, open_async, open_files, start};
#[cfg(feature = "launch")]
pub use terminal::terminal;

pub const TOKEN_VARIABLES: [&str; 2] = ["XDG_ACTIVATION_TOKEN", "DESKTOP_STARTUP_ID"];

/// What Sabine tells an app about itself, which the apps it opens must not
/// take for their own.
const IDENTITY_VARIABLES: [&str; 6] = [
    "SABINE_MANIFEST_PATH",
    "SABINE_APP_ID",
    "SABINE_WEB_ENTRY",
    "SABINE_DEV_URL",
    "THERMAL_ENV",
    "SABINE_RESTORE_WINDOWS",
];

const WEB_SCHEMES: [&str; 3] = ["http", "https", "mailto"];

/// The parameters of a command that only hands the page's token on.
#[derive(Deserialize, Type)]
pub struct Token {
    pub token: Option<String>,
}

/// Gives a launched program the token, or none, so it never reuses the one
/// this app was launched with, and none of this app's Sabine identity.
pub fn pass_token(command: &mut Command, token: Option<&str>) {
    for variable in IDENTITY_VARIABLES {
        command.env_remove(variable);
    }
    for variable in TOKEN_VARIABLES {
        match token {
            Some(token) => command.env(variable, token),
            None => command.env_remove(variable),
        };
    }
}

/// Whether `uri` is a web or mail link, the only kinds a page may ask to
/// open in another app.
pub fn is_web_link(uri: &str) -> bool {
    uri.split_once(':').is_some_and(|(scheme, rest)| {
        !rest.is_empty()
            && WEB_SCHEMES
                .iter()
                .any(|web| scheme.eq_ignore_ascii_case(web))
    })
}

/// Opens a web or mail link from a page in the person's default app for it.
#[cfg(feature = "launch")]
pub fn open_web_link(uri: &str, token: Option<&str>) -> Result<(), String> {
    if !is_web_link(uri) {
        return Err("Only web and mail links open in other apps".to_owned());
    }
    open(uri, token).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::is_web_link;

    #[test]
    fn web_and_mail_links_open() {
        assert!(is_web_link("https://luft.computer/"));
        assert!(is_web_link("HTTP://example.com"));
        assert!(is_web_link("mailto:mara@example.com"));
    }

    #[test]
    fn other_schemes_stay_closed() {
        for uri in [
            "file:///etc/passwd",
            "javascript:alert(1)",
            "smb://server/share",
            "ghelp:gnome-terminal",
            "luft-signin:?url=http://example.com",
            " https://example.com",
            "https:",
            "/home/mara/notes.md",
        ] {
            assert!(!is_web_link(uri), "{uri}");
        }
    }
}
