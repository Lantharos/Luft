use anyhow::{Context, Result, anyhow, bail};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use url::Url;

use super::super::http::{Answer, Auth, send};
use crate::bus::Error;

pub const ADDRESS: &str = "https://graph.microsoft.com/v1.0";
const IN_UTC: &str = "outlook.timezone=\"UTC\"";
const AS_TEXT: &str = "outlook.timezone=\"UTC\", outlook.body-content-type=\"text\"";
const JSON: (&str, &str) = ("Content-Type", "application/json");

/// Someone's calendars in Microsoft's Graph.
#[derive(Clone)]
pub struct Graph {
    address: Url,
    auth: Auth,
}

/// How event descriptions are wanted.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Body {
    AsWritten,
    Text,
}

#[derive(Deserialize)]
struct Page<T> {
    value: Vec<T>,
    #[serde(rename = "@odata.nextLink")]
    next: Option<String>,
}

#[derive(Default, Deserialize)]
struct Refusal {
    error: Reason,
}

#[derive(Default, Deserialize)]
struct Reason {
    code: String,
}

fn successful(answer: Answer, doing: &str) -> Result<Answer> {
    if answer.status == 400 {
        let refusal: Refusal = serde_json::from_str(&answer.body).unwrap_or_default();
        if refusal.error.code == "ErrorOccurrenceCrossingBoundary" {
            bail!(Error::Crossing(
                "Outlook can't move an event past the one before or after it.".to_owned()
            ));
        }
    }
    answer.successful(doing)
}

fn parsed<T: DeserializeOwned>(answer: &Answer) -> Result<T> {
    serde_json::from_str(&answer.body).context("Microsoft's answer couldn't be read")
}

impl Graph {
    pub fn new(address: Url, token: String) -> Self {
        Self {
            address,
            auth: Auth::Bearer { token },
        }
    }

    pub fn url(&self, segments: &[&str]) -> Result<Url> {
        let mut url = self.address.clone();
        url.path_segments_mut()
            .map_err(|()| anyhow!("Microsoft's address can't hold an event"))?
            .extend(["me", "calendars"])
            .extend(segments);
        Ok(url)
    }

    pub fn get<T: DeserializeOwned>(&self, url: &Url, body: Body, doing: &str) -> Result<T> {
        let prefer = match body {
            Body::AsWritten => IN_UTC,
            Body::Text => AS_TEXT,
        };
        let answer = send("GET", url, &self.auth, &[("Prefer", prefer)], None)?;
        parsed(&successful(answer, doing)?)
    }

    pub fn pages<T: DeserializeOwned>(&self, first: Url, doing: &str) -> Result<Vec<T>> {
        let mut all = Vec::new();
        let mut next = Some(first);
        while let Some(url) = next {
            let page: Page<T> = self.get(&url, Body::AsWritten, doing)?;
            all.extend(page.value);
            next = page.next.map(|next| Url::parse(&next)).transpose()?;
        }
        Ok(all)
    }

    /// Sends an event as `value`, unless it isn't the one with `etag` anymore.
    pub fn save<T: DeserializeOwned>(
        &self,
        method: &str,
        url: &Url,
        etag: Option<&str>,
        value: &Value,
    ) -> Result<T> {
        let mut headers = vec![JSON, ("Prefer", IN_UTC)];
        headers.extend(etag.map(|etag| ("If-Match", etag)));
        let answer = send(method, url, &self.auth, &headers, Some(&value.to_string()))?;
        parsed(&successful(answer, "saving the event")?)
    }

    pub fn delete(&self, url: &Url, etag: Option<&str>) -> Result<()> {
        let headers: Vec<_> = etag.map(|etag| ("If-Match", etag)).into_iter().collect();
        let answer = send("DELETE", url, &self.auth, &headers, None)?;
        if !matches!(answer.status, 404 | 410) {
            successful(answer, "removing the event")?;
        }
        Ok(())
    }
}
