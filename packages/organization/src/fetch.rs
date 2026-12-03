use std::time::Duration;

use luft_tls::Peer;

use crate::Error;

const TIMEOUT: Duration = Duration::from_secs(30);
const LARGEST: u64 = 1 << 20;

/// Downloads the file at an organization's address, trusting the certificate authorities the
/// computer trusts, the organization's own among them.
pub fn fetch(address: &str) -> Result<String, Error> {
    if !address.starts_with("https://") {
        return Err(Error::Address(address.to_owned()));
    }
    let unreachable = |error: ureq::Error| Error::Unreachable(error.to_string());
    ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .https_only(true)
        .tls_config(luft_tls::ureq(Peer::of(address)))
        .build()
        .new_agent()
        .get(address)
        .call()
        .map_err(unreachable)?
        .body_mut()
        .with_config()
        .limit(LARGEST)
        .read_to_string()
        .map_err(unreachable)
}
