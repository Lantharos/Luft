use std::sync::LazyLock;
use std::time::Duration;

use anyhow::{Result, bail};
use ureq::http::{Method, Request};
use url::Url;

use crate::bus::Error;

const ANSWER: Duration = Duration::from_secs(30);
const MOST_REDIRECTS: usize = 5;
const LARGEST_ANSWER: u64 = 64 * 1024 * 1024;

/// How to prove who's asking.
#[derive(Clone)]
pub enum Auth {
    None,
    Basic { user: String, password: String },
    Bearer { token: String },
}

impl Auth {
    fn header(&self) -> Option<String> {
        use base64::Engine;
        match self {
            Auth::None => None,
            Auth::Basic { user, password } => Some(format!(
                "Basic {}",
                base64::engine::general_purpose::STANDARD.encode(format!("{user}:{password}"))
            )),
            Auth::Bearer { token } => Some(format!("Bearer {token}")),
        }
    }
}

pub struct Answer {
    pub status: u16,
    pub url: Url,
    pub etag: Option<String>,
    pub body: String,
}

impl Answer {
    /// Fails with why unless the server answered with success.
    pub fn successful(self, doing: &str) -> Result<Self> {
        let status = self.status;
        Err(match status {
            200..=299 => return Ok(self),
            401 => Error::SignIn(format!(
                "The server didn't accept the sign-in while {doing}"
            )),
            403 => Error::Refused(format!("The server doesn't allow {doing}")),
            404 | 410 => Error::Gone("The server doesn't have that anymore".to_owned()),
            409 | 412 => Error::Changed("It changed on the server meanwhile".to_owned()),
            429 | 500..=599 => {
                Error::Unavailable(format!("The server answered {status} while {doing}"))
            }
            _ => Error::Refused(format!("The server answered {status} while {doing}")),
        }
        .into())
    }
}

fn unanswered(url: &Url, error: &ureq::Error) -> Error {
    let words = format!(
        "{} didn't answer: {error}",
        url.host_str().unwrap_or("The server")
    );
    match error {
        ureq::Error::Io(_)
        | ureq::Error::Timeout(_)
        | ureq::Error::HostNotFound
        | ureq::Error::ConnectionFailed => Error::Offline(words),
        _ => Error::Unavailable(words),
    }
}

fn astray() -> Error {
    Error::Unavailable("The server keeps sending requests elsewhere.".to_owned())
}

fn agent() -> &'static ureq::Agent {
    static AGENT: LazyLock<ureq::Agent> = LazyLock::new(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(ANSWER))
            .http_status_as_error(false)
            .max_redirects(0)
            .allow_non_standard_methods(true)
            .user_agent("Luft")
            .tls_config(luft_tls::ureq(luft_tls::Peer::Anyone))
            .build()
            .into()
    });
    &AGENT
}

fn is_loopback(url: &Url) -> bool {
    matches!(
        url.host_str(),
        Some("localhost" | "127.0.0.1" | "[::1]" | "::1")
    )
}

/// Sends a request, following redirects with the same method and body, as
/// CalDAV servers expect.
pub fn send(
    method: &str,
    url: &Url,
    auth: &Auth,
    headers: &[(&str, &str)],
    body: Option<&str>,
) -> Result<Answer> {
    let method = Method::from_bytes(method.as_bytes())?;
    let initial_origin = url.origin();
    let mut url = url.clone();
    for _ in 0..=MOST_REDIRECTS {
        let mut request = Request::builder().method(method.clone()).uri(url.as_str());
        if url.origin() == initial_origin
            && let Some(header) = auth.header()
        {
            request = request.header("Authorization", header);
        }
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        let sent = match body {
            Some(body) => agent().run(request.body(body.to_owned())?),
            None => agent().run(request.body(())?),
        };
        let mut answer = sent.map_err(|error| unanswered(&url, &error))?;
        let status = answer.status().as_u16();
        let header = |name: &str| {
            answer
                .headers()
                .get(name)
                .and_then(|value| value.to_str().ok())
                .map(str::to_owned)
        };
        if (300..400).contains(&status) && status != 304 {
            let location = header("location").ok_or_else(astray)?;
            let next = url.join(&location)?;
            let allowed_http =
                next.scheme() == "http" && url.scheme() == "http" && is_loopback(&next);
            if next.scheme() != "https" && !allowed_http {
                bail!(Error::Unprotected(
                    "The server sent the request to an unprotected address.".to_owned()
                ));
            }
            url = next;
            continue;
        }
        let etag = header("etag");
        let body = answer
            .body_mut()
            .with_config()
            .limit(LARGEST_ANSWER)
            .read_to_string()
            .map_err(|error| unanswered(&url, &error))?;
        return Ok(Answer {
            status,
            url,
            etag,
            body,
        });
    }
    bail!(astray())
}
