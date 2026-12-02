use anyhow::{Result, anyhow, bail};

use super::http;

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
        .map_err(|error| anyhow!("The server didn't answer: {error}"))?;
    match answer.status().as_u16() {
        207 => Ok(()),
        401 | 403 => bail!("unauthorized: The server didn't accept that user name and password."),
        status => bail!("That address doesn't lead to a calendar server ({status})"),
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
