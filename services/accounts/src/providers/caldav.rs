use anyhow::{Context, Result, anyhow, bail};
use luft_accounts::types::Provider;
use luft_i18n::t;

use super::http;
use super::trouble::offline;
use crate::L10N;
use crate::bus::Error;

const PRINCIPAL: &str = r#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>"#;

/// Checks that a calendar server takes the user name and password.
pub fn verify(server: &str, user: &str, password: &str) -> Result<()> {
    use base64::Engine;
    let authorization = format!(
        "Basic {}",
        base64::engine::general_purpose::STANDARD.encode(format!("{user}:{password}"))
    );
    let request = ureq::http::Request::builder()
        .method(ureq::http::Method::from_bytes(b"PROPFIND")?)
        .uri(server)
        .header("Authorization", authorization)
        .header("Depth", "0")
        .header("Content-Type", "application/xml; charset=utf-8")
        .body(PRINCIPAL)?;
    let answer = http()
        .configure_request(request)
        .http_status_as_error(false)
        .allow_non_standard_methods(true)
        .build();
    let answer = http()
        .run(answer)
        .with_context(|| Error::Offline(offline(Provider::Caldav)))?;
    match answer.status().as_u16() {
        207 => Ok(()),
        401 | 403 => bail!(Error::SignIn(t!(L10N, "signin-wrong"))),
        status => Err(anyhow!("it answered {status}")
            .context(Error::Failed(t!(L10N, "signin-not-calendars")))),
    }
}

pub fn nextcloud_address(server: &str) -> String {
    format!("{server}/remote.php/dav/")
}

pub const ICLOUD: &str = "https://caldav.icloud.com/";

pub fn google_address(user: &str) -> String {
    format!(
        "https://apidata.googleusercontent.com/caldav/v2/{}/user",
        super::encode_path(user)
    )
}
