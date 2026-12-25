use std::iter;
use std::path::Path;

use lol_html::{RewriteStrSettings, element, rewrite_str};
use mail_builder::MessageBuilder;
use mail_builder::headers::Header;
use mail_builder::headers::address::Address as BuiltAddress;
use mail_builder::mime::MimePart;
use rand::RngExt;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::envelope::Address;
use super::files::File;
use super::plain::unescape;
use super::sanitize::{FILE, REMOTE};

const WRITTEN: &str = "<div>";
const QUOTED: &str = "<br><div class=\"mailman-quoted\">";

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Attached {
    pub path: String,
    pub name: String,
    pub cid: Option<String>,
}

/// A mail as the composer holds it, so it can be put back as it was.
#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Composition {
    pub account: i64,
    pub identity: i64,
    pub from: Option<String>,
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    pub show_copies: bool,
    pub subject: String,
    pub body: String,
    pub quote: String,
    pub attachments: Vec<File>,
    pub in_reply_to: Option<String>,
    pub references: Vec<String>,
    pub replaces: Option<i64>,
    pub remind_after: Option<i64>,
}

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    pub account: i64,
    pub identity: i64,
    pub from: Option<String>,
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    pub subject: String,
    pub html: String,
    pub quote: String,
    pub text: String,
    pub attachments: Vec<Attached>,
    pub in_reply_to: Option<String>,
    pub references: Vec<String>,
    pub send_at: Option<i64>,
    pub remind_after: Option<i64>,
}

pub struct Sender {
    pub from: Address,
    pub reply_to: String,
    pub on_behalf_of: Option<String>,
}

/// What was written and what it quotes, out of a mail's HTML.
pub fn split_quote(html: &str) -> (&str, &str) {
    let html = html.trim();
    let (written, quoted) = html
        .rsplit_once("</div>")
        .and_then(|(html, _)| html.strip_prefix(WRITTEN))
        .map_or((html, ""), |html| {
            html.split_once(QUOTED).unwrap_or((html, ""))
        });
    (written, quoted.strip_suffix("</div>").unwrap_or(quoted))
}

pub struct Built {
    pub raw: Vec<u8>,
    pub recipients: Vec<String>,
}

impl Draft {
    /// The mail's HTML as its recipients get it. The pictures of a quoted
    /// message, which the reader shows from this computer's files, go along as
    /// parts of the mail.
    fn outgoing_html(
        &self,
        is_own_file: impl Fn(&Path) -> bool,
    ) -> Result<(String, Vec<Attached>), String> {
        if self.html.is_empty() && self.quote.is_empty() {
            return Ok(Default::default());
        }
        let html = if self.quote.is_empty() {
            format!("{WRITTEN}{}</div>", self.html)
        } else {
            format!("{WRITTEN}{}{QUOTED}{}</div></div>", self.html, self.quote)
        };
        let mut pictures: Vec<Attached> = Vec::new();
        let html = rewrite_str(
            &html,
            RewriteStrSettings::new().append_element_content_handler(element!("img", |image| {
                let file = image.get_attribute(FILE).map(|path| unescape(&path));
                let remote = image.get_attribute(REMOTE);
                image.remove_attribute(FILE);
                image.remove_attribute(REMOTE);
                if let Some(path) = file {
                    if !is_own_file(Path::new(&path)) {
                        image.remove();
                        return Ok(());
                    }
                    let known = pictures.iter().position(|picture| picture.path == path);
                    let index = known.unwrap_or(pictures.len());
                    let cid = format!("quoted-{index}@mailman");
                    image.set_attribute("src", &format!("cid:{cid}"))?;
                    if known.is_none() {
                        pictures.push(Attached {
                            path,
                            name: String::new(),
                            cid: Some(cid),
                        });
                    }
                } else if let Some(url) = remote {
                    image.set_attribute("src", &url)?;
                }
                Ok(())
            })),
        )
        .map_err(|error| error.to_string())?;
        Ok((html, pictures))
    }
}

fn built_addresses(addresses: &[Address]) -> BuiltAddress<'static> {
    BuiltAddress::new_list(
        addresses
            .iter()
            .map(|address| {
                BuiltAddress::new_address(
                    Some(address.name.clone()).filter(|name| !name.is_empty()),
                    address.address.clone(),
                )
            })
            .collect(),
    )
}

fn content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("png") => "image/png",
        Some("avif") => "image/avif",
        Some("bmp") => "image/bmp",
        Some("heic") => "image/heic",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("svg") => "image/svg+xml",
        Some("pdf") => "application/pdf",
        Some("txt" | "md") => "text/plain",
        Some("html" | "htm") => "text/html",
        Some("zip") => "application/zip",
        Some("ics") => "text/calendar",
        Some("csv") => "text/csv",
        Some("json") => "application/json",
        _ => "application/octet-stream",
    }
}

pub fn message_id(from: &str) -> String {
    let domain = from.rsplit('@').next().unwrap_or("mailman.local");
    let token: String = rand::rng()
        .sample_iter(rand::distr::Alphanumeric)
        .take(24)
        .map(char::from)
        .collect();
    format!("{token}@{domain}")
}

fn body(draft: &Draft, html: String, pictures: &[Attached]) -> Result<MimePart<'static>, String> {
    let mut body = MimePart::new("text/plain", draft.text.clone());
    if !html.is_empty() {
        let html = MimePart::new("text/html", html);
        body = MimePart::new("multipart/alternative", vec![body, html]);
    }
    let (mut shown, mut attached) = (Vec::new(), Vec::new());
    for file in draft.attachments.iter().chain(pictures) {
        let path = Path::new(&file.path);
        let bytes = std::fs::read(path)
            .map_err(|error| format!("{} couldn't be attached: {error}", file.name))?;
        let part = MimePart::new(content_type(path), bytes);
        match &file.cid {
            Some(cid) => shown.push(part.inline().cid(cid.clone())),
            None => attached.push(part.attachment(file.name.clone())),
        }
    }
    for (kind, files) in [("multipart/related", shown), ("multipart/mixed", attached)] {
        if !files.is_empty() {
            body = MimePart::new(kind, iter::once(body).chain(files).collect::<Vec<_>>());
        }
    }
    Ok(body)
}

pub fn build(
    draft: &Draft,
    sender: &Sender,
    is_own_file: impl Fn(&Path) -> bool,
) -> Result<Built, String> {
    let Sender {
        from,
        reply_to,
        on_behalf_of,
    } = sender;
    let (html, pictures) = draft.outgoing_html(is_own_file)?;
    let message_id = message_id(&from.address);
    let mut builder = MessageBuilder::new()
        .from(BuiltAddress::new_address(
            Some(from.name.clone()).filter(|name| !name.is_empty()),
            from.address.clone(),
        ))
        .subject(draft.subject.clone())
        .message_id(message_id)
        .date(crate::store::now())
        .body(body(draft, html, &pictures)?);
    if let Some(account) = on_behalf_of {
        builder = builder.sender(BuiltAddress::new_address(None::<String>, account.clone()));
    }
    if !reply_to.is_empty() {
        builder = builder.reply_to(BuiltAddress::new_address(None::<String>, reply_to.clone()));
    }
    if !draft.to.is_empty() {
        builder = builder.to(built_addresses(&draft.to));
    }
    if !draft.cc.is_empty() {
        builder = builder.cc(built_addresses(&draft.cc));
    }
    if let Some(parent) = &draft.in_reply_to {
        builder = builder.in_reply_to(parent.clone());
    }
    if !draft.references.is_empty() {
        builder = builder.references(draft.references.clone());
    }
    let raw = builder.write_to_vec().map_err(|error| error.to_string())?;
    let recipients = draft
        .to
        .iter()
        .chain(&draft.cc)
        .chain(&draft.bcc)
        .map(|address| address.address.clone())
        .collect();
    Ok(Built { raw, recipients })
}

/// The same mail for the Drafts folder, where the hidden recipients have to be
/// kept too.
pub fn with_bcc(raw: &[u8], bcc: &[Address]) -> Vec<u8> {
    const NAME: &[u8] = b"Bcc: ";
    let mut kept = Vec::with_capacity(raw.len() + 64 * bcc.len());
    if !bcc.is_empty() {
        kept.extend_from_slice(NAME);
        built_addresses(bcc).write_header(&mut kept, NAME.len());
    }
    kept.extend_from_slice(raw);
    kept
}
