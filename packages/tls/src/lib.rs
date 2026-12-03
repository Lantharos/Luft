//! TLS for Luft: aws-lc-rs with hybrid post-quantum key exchange. Luft's own
//! servers get only hybrid groups; everyone else gets X25519MLKEM768 first
//! and the classic groups after it.

use std::sync::{Arc, LazyLock};

use rustls::crypto::CryptoProvider;
use rustls::crypto::aws_lc_rs::{self, kx_group};

const LUFT_DOMAINS: [&str; 3] = ["luft.computer", "schelf.store", "pult.sh"];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Peer {
    /// luft.computer, schelf.store, Pult and their subdomains.
    Luft,
    Anyone,
}

impl Peer {
    pub fn of(url: &str) -> Self {
        let rest = url.split_once("://").map_or(url, |(_, rest)| rest);
        let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
        let host = authority.rsplit('@').next().unwrap_or_default();
        let host = host
            .split(':')
            .next()
            .unwrap_or_default()
            .trim_end_matches('.')
            .to_ascii_lowercase();
        let ours = LUFT_DOMAINS.iter().any(|domain| {
            host.strip_suffix(domain)
                .is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
        });
        if ours { Self::Luft } else { Self::Anyone }
    }
}

static ANYONE: LazyLock<Arc<CryptoProvider>> =
    LazyLock::new(|| Arc::new(aws_lc_rs::default_provider()));

static LUFT: LazyLock<Arc<CryptoProvider>> = LazyLock::new(|| {
    Arc::new(CryptoProvider {
        cipher_suites: aws_lc_rs::DEFAULT_CIPHER_SUITES
            .iter()
            .copied()
            .filter(|suite| suite.tls13().is_some())
            .collect(),
        kx_groups: vec![kx_group::X25519MLKEM768, kx_group::SECP256R1MLKEM768],
        ..aws_lc_rs::default_provider()
    })
});

pub fn provider(peer: Peer) -> Arc<CryptoProvider> {
    match peer {
        Peer::Luft => LUFT.clone(),
        Peer::Anyone => ANYONE.clone(),
    }
}

/// Makes the provider for everyone else this process's default, for
/// libraries that choose their own TLS settings.
pub fn install() {
    let _ = Arc::unwrap_or_clone(provider(Peer::Anyone)).install_default();
}

/// TLS for a ureq agent: this provider, checked against the system's
/// certificate authorities.
#[cfg(feature = "ureq")]
pub fn ureq(peer: Peer) -> ureq::tls::TlsConfig {
    ureq::tls::TlsConfig::builder()
        .root_certs(ureq::tls::RootCerts::PlatformVerifier)
        .unversioned_rustls_crypto_provider(provider(peer))
        .build()
}

/// One ureq agent for Luft's servers and one for everyone else, made alike.
#[cfg(feature = "ureq")]
pub struct Agents {
    luft: ureq::Agent,
    anyone: ureq::Agent,
}

#[cfg(feature = "ureq")]
impl Agents {
    pub fn new(make: impl Fn(ureq::tls::TlsConfig) -> ureq::Agent) -> Self {
        Self {
            luft: make(ureq(Peer::Luft)),
            anyone: make(ureq(Peer::Anyone)),
        }
    }

    pub fn to(&self, url: &str) -> &ureq::Agent {
        match Peer::of(url) {
            Peer::Luft => &self.luft,
            Peer::Anyone => &self.anyone,
        }
    }
}

#[cfg(test)]
mod tests;
