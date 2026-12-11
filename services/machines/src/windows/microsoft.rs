//! Finding Windows 11 on Microsoft's download page the way its own page
//! does: a session the page's checks know, the disc's languages, then a
//! download link for one of them.

use anyhow::{Context, Result, anyhow, bail};
use rand::RngExt;
use serde::Deserialize;

use super::download::agent;

const PRODUCT_EDITION: &str = "3813";
const PROFILE: &str = "606624d44113";
const ORGANIZATION: &str = "y6jn8c31";
const INSTANCE: &str = "560dc9f3-1aa5-4a2f-b63c-9e18f8d0e175";
const PAGE: &str = "https://www.microsoft.com/software-download/windows11";
const CONNECTOR: &str = "https://www.microsoft.com/software-download-connector/api";
const X64: u32 = 1;

pub struct Disc {
    pub url: String,
    /// The disc's file name, which names its build and language.
    pub name: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Skus {
    #[serde(default)]
    skus: Vec<Sku>,
    #[serde(default)]
    errors: Vec<Problem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Sku {
    id: String,
    language: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Links {
    #[serde(default)]
    product_download_options: Vec<Link>,
    #[serde(default)]
    errors: Vec<Problem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Link {
    uri: String,
    download_type: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Problem {
    value: String,
}

fn session() -> String {
    let bytes: [u8; 16] = rand::rng().random();
    let hex: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
    format!(
        "{}-{}-4{}-a{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[13..16],
        &hex[17..20],
        &hex[20..]
    )
}

fn text(url: &str, referer: Option<&str>) -> Result<String> {
    let mut request = agent().get(url);
    if let Some(referer) = referer {
        request = request.header("Referer", referer);
    }
    let mut answer = request
        .call()
        .context("Microsoft's download page didn't answer")?;
    Ok(answer.body_mut().read_to_string()?)
}

/// What follows the first of `starts` in `text`, as far as `keep` allows.
fn after<'a>(text: &'a str, starts: &[&str], keep: fn(char) -> bool) -> Option<&'a str> {
    let rest = starts
        .iter()
        .find_map(|start| Some(&text[text.find(start)? + start.len()..]))?;
    let found = &rest[..rest
        .find(|character| !keep(character))
        .unwrap_or(rest.len())];
    (!found.is_empty()).then_some(found)
}

/// Lets the session through the checks the download page runs in a browser.
fn admit(session: &str) -> Result<()> {
    text(
        &format!("https://vlscppe.microsoft.com/tags?org_id={ORGANIZATION}&session_id={session}"),
        None,
    )?;
    let script = text(
        &format!(
            "https://ov-df.microsoft.com/mdt.js?instanceId={INSTANCE}&PageId=si&session_id={session}"
        ),
        None,
    )?;
    let w = after(&script, &["?w=", "&w="], |character| {
        character.is_ascii_hexdigit()
    })
    .context("Microsoft's download page changed")?;
    let ticks = after(&script, &["rticks=\"+", "rticks=\""], |character| {
        character.is_ascii_digit()
    })
    .context("Microsoft's download page changed")?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| since.as_millis());
    text(
        &format!(
            "https://ov-df.microsoft.com/?session_id={session}&CustomerId={INSTANCE}&PageId=si&w={w}&mdt={now}&rticks={ticks}"
        ),
        None,
    )?;
    Ok(())
}

fn refused(problems: &[Problem]) -> anyhow::Error {
    let reason = problems
        .first()
        .map_or("it gave no reason", |problem| problem.value.as_str());
    anyhow!("Microsoft didn't hand out Windows to this computer right now: {reason}")
}

fn find_blocking(language: &str) -> Result<Disc> {
    let session = session();
    admit(&session)?;
    let skus: Skus = serde_json::from_str(&text(
        &format!(
            "{CONNECTOR}/getskuinformationbyproductedition?profile={PROFILE}&productEditionId={PRODUCT_EDITION}&SKU=undefined&friendlyFileName=undefined&Locale=en-US&sessionID={session}"
        ),
        None,
    )?)?;
    if !skus.errors.is_empty() {
        return Err(refused(&skus.errors));
    }
    let sku = skus
        .skus
        .iter()
        .find(|sku| sku.language == language)
        .with_context(|| format!("Microsoft doesn't offer Windows in {language}"))?;
    let links: Links = serde_json::from_str(&text(
        &format!(
            "{CONNECTOR}/GetProductDownloadLinksBySku?profile={PROFILE}&productEditionId=undefined&SKU={}&friendlyFileName=undefined&Locale=en-US&sessionID={session}",
            sku.id
        ),
        Some(PAGE),
    )?)?;
    if !links.errors.is_empty() {
        return Err(refused(&links.errors));
    }
    let link = links
        .product_download_options
        .into_iter()
        .find(|link| link.download_type == X64)
        .context("Microsoft offered no Windows for this kind of computer")?;
    let name = link
        .uri
        .split('?')
        .next()
        .and_then(|path| path.rsplit('/').next())
        .filter(|name| name.ends_with(".iso") && !name.contains(".."))
        .context("Microsoft's download link changed")?
        .to_owned();
    if !link.uri.starts_with("https://") {
        bail!("Microsoft's download link isn't encrypted");
    }
    Ok(Disc {
        url: link.uri,
        name,
    })
}

/// The newest Windows 11 disc in `language`, as Microsoft names languages.
pub async fn find(language: &'static str) -> Result<Disc> {
    tokio::task::spawn_blocking(move || find_blocking(language)).await?
}
