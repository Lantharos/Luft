use luft_accounts::types::{DriveState, Provider};
use luft_i18n::t;
use zbus::DBusError;

use crate::L10N;
use crate::bus::Error;

/// What stands in the way of an account, and what to say about it.
#[derive(Debug, PartialEq, Eq)]
pub enum Trouble {
    SignInAgain(String),
    Offline,
    /// Something Luft has words for.
    Said(String),
    Unknown,
}

impl Trouble {
    /// How the drive stands with this in its way, and why.
    pub fn shown(self, provider: Provider) -> (DriveState, String) {
        match self {
            Trouble::SignInAgain(reason) => (DriveState::SignInAgain, reason),
            Trouble::Offline => (DriveState::Offline, offline(provider)),
            Trouble::Said(words) => (DriveState::Problem, words),
            Trouble::Unknown => (
                DriveState::Problem,
                match own_server(provider) {
                    true => t!(L10N, "drive-problem-server"),
                    false => t!(L10N, "drive-problem", service = provider.name()),
                },
            ),
        }
    }
}

fn own_server(provider: Provider) -> bool {
    matches!(
        provider,
        Provider::Nextcloud | Provider::Webdav | Provider::Caldav
    )
}

fn mentions(error: &str, needles: &[&str]) -> bool {
    let error = error.to_ascii_lowercase();
    needles.iter().any(|needle| error.contains(needle))
}

pub fn classify(provider: Provider, error: &anyhow::Error) -> Trouble {
    let named = error.downcast_ref::<Error>();
    match named {
        Some(Error::SignIn(reason)) => return Trouble::SignInAgain(reason.clone()),
        Some(Error::Offline(_)) => return Trouble::Offline,
        _ => {}
    }
    let printed = format!("{error:#}");
    if mentions(
        &printed,
        &[
            "no such host",
            "host not found",
            "connection refused",
            "network is unreachable",
            "i/o timeout",
            "tls handshake timeout",
            "context deadline exceeded",
            "connection reset",
            "no route to host",
            "name resolution",
            "failed to lookup address",
        ],
    ) {
        return Trouble::Offline;
    }
    if let Some(words) = named.and_then(|named| named.description()) {
        return Trouble::Said(words.to_owned());
    }
    match provider {
        Provider::Icloud
            if mentions(
                &printed,
                &[
                    "requestpcs",
                    "pcs cookies",
                    "missing pcs",
                    "advanced data protection",
                ],
            ) =>
        {
            Trouble::SignInAgain(t!(L10N, "again-apple-protected"))
        }
        Provider::Icloud if mentions(&printed, &["incorrect username or password", "-20101"]) => {
            Trouble::SignInAgain(t!(L10N, "signin-wrong-apple"))
        }
        Provider::Icloud
            if mentions(
                &printed,
                &[
                    "trust token",
                    "please reauth",
                    "reauthenticate",
                    "unauthorized",
                    "421",
                    "401",
                ],
            ) =>
        {
            Trouble::SignInAgain(t!(L10N, "again-apple"))
        }
        Provider::Dropbox | Provider::Google
            if mentions(
                &printed,
                &[
                    "invalid_grant",
                    "expired_access_token",
                    "invalid_access_token",
                    "couldn't fetch token",
                    "unauthorized",
                    "token expired",
                    "insufficient authentication scopes",
                    "insufficientpermissions",
                ],
            ) =>
        {
            Trouble::SignInAgain(again(provider))
        }
        Provider::Nextcloud | Provider::Webdav if mentions(&printed, &["401", "unauthorized"]) => {
            Trouble::SignInAgain(t!(L10N, "signin-wrong"))
        }
        _ => Trouble::Unknown,
    }
}

pub fn again(provider: Provider) -> String {
    t!(L10N, "again-service", service = provider.name())
}

pub fn offline(provider: Provider) -> String {
    if own_server(provider) {
        t!(L10N, "drive-offline-server")
    } else {
        t!(L10N, "drive-offline", service = provider.name())
    }
}

/// An error as apps hear it, with what went wrong underneath in the journal.
pub fn explained(provider: Provider, error: anyhow::Error) -> Error {
    eprintln!("{}: {error:#}", provider.name());
    match classify(provider, &error) {
        Trouble::SignInAgain(reason) => Error::SignIn(reason),
        Trouble::Offline => Error::Offline(offline(provider)),
        Trouble::Said(_) => error.into(),
        Trouble::Unknown => Error::Failed(t!(L10N, "account-failed")),
    }
}

/// Why signing in didn't work.
pub fn explain_sign_in(provider: Provider, error: &anyhow::Error) -> String {
    match classify(provider, error) {
        Trouble::Offline => offline(provider),
        Trouble::Said(words) => words,
        Trouble::SignInAgain(reason)
            if !matches!(provider, Provider::Dropbox | Provider::Google) =>
        {
            reason
        }
        Trouble::SignInAgain(_) | Trouble::Unknown => t!(L10N, "signin-failed"),
    }
}

#[cfg(test)]
mod tests {
    use anyhow::anyhow;
    use luft_accounts::types::Provider;
    use luft_i18n::t;

    use super::{Trouble, classify};
    use crate::L10N;

    #[test]
    fn apple_problems_ask_for_the_right_thing() {
        for (error, reason) in [
            (
                "requestPCS(iclouddrive): timed out waiting for device approval after 5 minutes",
                t!(L10N, "again-apple-protected"),
            ),
            (
                "trust token expired, please reauth",
                t!(L10N, "again-apple"),
            ),
            (
                "authSRPComplete: sign in failed: 401 : {\"code\" : \"-20101\"}",
                t!(L10N, "signin-wrong-apple"),
            ),
        ] {
            assert_eq!(
                classify(Provider::Icloud, &anyhow!(error)),
                Trouble::SignInAgain(reason)
            );
        }
    }

    #[test]
    fn network_failures_are_not_sign_in_problems() {
        assert_eq!(
            classify(
                Provider::Dropbox,
                &anyhow!(
                    "Post \"https://api.dropboxapi.com\": dial tcp: lookup api.dropboxapi.com: no such host"
                )
            ),
            Trouble::Offline
        );
        assert!(matches!(
            classify(
                Provider::Dropbox,
                &anyhow!("couldn't fetch token: invalid_grant")
            ),
            Trouble::SignInAgain(_)
        ));
    }
}
