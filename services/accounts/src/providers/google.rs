use std::collections::HashMap;
use std::fs::File as Disk;
use std::io;
use std::path::Path;
use std::sync::LazyLock;
use std::time::Duration;

use anyhow::{Context, Result, anyhow, bail};
use luft_accounts::types::{DocumentKind, ExportFormat, Provider};
use luft_i18n::t;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use ureq::http::Response;

use super::http;
use super::trouble::{again, offline};
use crate::L10N;
use crate::bus::Error;

const API: &str = "https://www.googleapis.com/drive/v3";
const FILE_FIELDS: &str = "id,name,mimeType,modifiedTime,webViewLink,parents,driveId,sharedWithMeTime,trashed,shortcutDetails(targetId,targetMimeType)";
const PAGE: &str = "1000";
const APPS: &str = "application/vnd.google-apps.";
pub const FOLDER: &str = "application/vnd.google-apps.folder";
const SHORTCUT: &str = "application/vnd.google-apps.shortcut";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct File {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    #[serde(default)]
    pub modified_time: Option<String>,
    #[serde(default)]
    pub web_view_link: Option<String>,
    #[serde(default)]
    pub parents: Vec<String>,
    #[serde(default)]
    pub drive_id: Option<String>,
    #[serde(default)]
    pub shared_with_me_time: Option<String>,
    #[serde(default)]
    pub trashed: bool,
    #[serde(default)]
    pub shortcut_details: Option<Shortcut>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Shortcut {
    pub target_id: String,
    #[serde(default)]
    pub target_mime_type: Option<String>,
}

impl File {
    pub fn is_folder(&self) -> bool {
        self.mime_type == FOLDER
    }

    /// The Google document this is, or a shortcut leads to.
    pub fn document(&self) -> Option<(DocumentKind, &str)> {
        match &self.shortcut_details {
            Some(shortcut) if self.mime_type == SHORTCUT => {
                kind(shortcut.target_mime_type.as_deref()?)
                    .map(|kind| (kind, shortcut.target_id.as_str()))
            }
            _ => kind(&self.mime_type).map(|kind| (kind, self.id.as_str())),
        }
    }
}

pub fn kind(mime: &str) -> Option<DocumentKind> {
    let kind = mime.strip_prefix(APPS)?;
    Some(match kind {
        "document" => DocumentKind::Document,
        "spreadsheet" => DocumentKind::Spreadsheet,
        "presentation" => DocumentKind::Presentation,
        "drawing" => DocumentKind::Drawing,
        "form" => DocumentKind::Form,
        "folder" | "shortcut" => return None,
        _ => DocumentKind::Other,
    })
}

/// What Google calls a format, and the extension the copy gets.
pub fn export_type(
    kind: DocumentKind,
    format: ExportFormat,
) -> Option<(&'static [&'static str], &'static str)> {
    use DocumentKind::{Document, Drawing, Presentation, Spreadsheet};
    use ExportFormat::{Csv, Office, OpenDocument, Pdf, Png, Svg};
    if !kind.formats().contains(&format) {
        return None;
    }
    Some(match (kind, format) {
        (_, Pdf) => (&["application/pdf"], "pdf"),
        (Document, Office) => (
            &["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
            "docx",
        ),
        (Document, OpenDocument) => (&["application/vnd.oasis.opendocument.text"], "odt"),
        (Spreadsheet, Office) => (
            &["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
            "xlsx",
        ),
        (Spreadsheet, OpenDocument) => (
            &[
                "application/vnd.oasis.opendocument.spreadsheet",
                "application/x-vnd.oasis.opendocument.spreadsheet",
            ],
            "ods",
        ),
        (Spreadsheet, Csv) => (&["text/csv"], "csv"),
        (Presentation, Office) => (
            &["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
            "pptx",
        ),
        (Presentation, OpenDocument) => {
            (&["application/vnd.oasis.opendocument.presentation"], "odp")
        }
        (Drawing, Png) => (&["image/png"], "png"),
        (Drawing, Svg) => (&["image/svg+xml"], "svg"),
        _ => return None,
    })
}

#[derive(Default, Deserialize)]
struct Refusal {
    error: Option<RefusalDetail>,
}

#[derive(Deserialize)]
struct RefusalDetail {
    message: String,
    #[serde(default)]
    errors: Vec<Reason>,
}

#[derive(Deserialize)]
struct Reason {
    reason: String,
}

fn transfers() -> &'static ureq::Agent {
    static AGENT: LazyLock<ureq::Agent> = LazyLock::new(|| {
        ureq::Agent::config_builder()
            .timeout_connect(Some(Duration::from_secs(30)))
            .timeout_recv_response(Some(Duration::from_secs(60)))
            .tls_config(luft_tls::ureq(luft_tls::Peer::Anyone))
            .build()
            .into()
    });
    &AGENT
}

fn bearer(access: &str) -> String {
    format!("Bearer {access}")
}

fn answered(sent: Result<Response<ureq::Body>, ureq::Error>) -> Result<Response<ureq::Body>> {
    let mut answer = sent.with_context(|| Error::Offline(offline(Provider::Google)))?;
    let status = answer.status();
    if status.is_success() {
        return Ok(answer);
    }
    let refusal: Refusal = answer.body_mut().read_json().unwrap_or_default();
    let (message, reason) = match refusal.error {
        Some(detail) => (
            detail.message,
            detail.errors.into_iter().next().map(|reason| reason.reason),
        ),
        None => (status.to_string(), None),
    };
    let refused = match reason {
        Some(reason) => anyhow!("{message} ({reason})"),
        None => anyhow!(message),
    };
    Err(if status == 401 {
        refused.context(Error::SignIn(again(Provider::Google)))
    } else {
        refused
    })
}

fn get<T: DeserializeOwned>(access: &str, url: &str, query: &[(&str, &str)]) -> Result<T> {
    answered(
        http()
            .get(url)
            .config()
            .http_status_as_error(false)
            .build()
            .header("Authorization", &bearer(access))
            .query_pairs(query.iter().copied())
            .call(),
    )?
    .body_mut()
    .with_config()
    .limit(64 * 1024 * 1024)
    .read_json()
    .context("the answer couldn't be read")
}

fn patch(access: &str, id: &str, change: Value) -> Result<File> {
    answered(
        http()
            .patch(&format!("{API}/files/{id}"))
            .config()
            .http_status_as_error(false)
            .build()
            .header("Authorization", &bearer(access))
            .query("supportsAllDrives", "true")
            .query("fields", FILE_FIELDS)
            .send_json(change),
    )?
    .body_mut()
    .read_json()
    .context("the answer couldn't be read")
}

/// Where to list files: a folder, or one of the places Drive has no folder for.
pub enum Within {
    MyDrive,
    SharedWithMe,
    Folder { id: String, drive: Option<String> },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FilePage {
    #[serde(default)]
    files: Vec<File>,
    next_page_token: Option<String>,
}

pub fn children(access: &str, within: &Within) -> Result<Vec<File>> {
    let (query, drive) = match within {
        Within::MyDrive => ("'root' in parents and trashed = false".to_owned(), None),
        Within::SharedWithMe => ("sharedWithMe and trashed = false".to_owned(), None),
        Within::Folder { id, drive } => (
            format!("'{id}' in parents and trashed = false"),
            drive.as_deref(),
        ),
    };
    let fields = format!("nextPageToken,files({FILE_FIELDS})");
    let mut files = Vec::new();
    let mut page: Option<String> = None;
    loop {
        let mut query = vec![
            ("q", query.as_str()),
            ("fields", fields.as_str()),
            ("pageSize", PAGE),
            ("supportsAllDrives", "true"),
            ("includeItemsFromAllDrives", "true"),
        ];
        match drive {
            Some(drive) => query.extend([("corpora", "drive"), ("driveId", drive)]),
            None => query.push(("corpora", "user")),
        }
        if let Some(page) = &page {
            query.push(("pageToken", page));
        }
        let answer: FilePage = get(access, &format!("{API}/files"), &query)?;
        files.extend(answer.files);
        match answer.next_page_token {
            Some(next) => page = Some(next),
            None => return Ok(files),
        }
    }
}

pub fn root(access: &str) -> Result<String> {
    #[derive(Deserialize)]
    struct Root {
        id: String,
    }
    Ok(get::<Root>(access, &format!("{API}/files/root"), &[("fields", "id")])?.id)
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct SharedDrive {
    pub id: String,
    pub name: String,
}

pub fn shared_drives(access: &str) -> Result<Vec<SharedDrive>> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Page {
        #[serde(default)]
        drives: Vec<SharedDrive>,
        next_page_token: Option<String>,
    }
    let mut drives = Vec::new();
    let mut page: Option<String> = None;
    loop {
        let mut query = vec![
            ("pageSize", "100"),
            ("fields", "nextPageToken,drives(id,name)"),
        ];
        if let Some(page) = &page {
            query.push(("pageToken", page));
        }
        let answer: Page = get(access, &format!("{API}/drives"), &query)?;
        drives.extend(answer.drives);
        match answer.next_page_token {
            Some(next) => page = Some(next),
            None => return Ok(drives),
        }
    }
}

pub fn start_page_token(access: &str) -> Result<String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Start {
        start_page_token: String,
    }
    Ok(get::<Start>(
        access,
        &format!("{API}/changes/startPageToken"),
        &[("supportsAllDrives", "true")],
    )?
    .start_page_token)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    #[serde(default)]
    pub change_type: Option<String>,
    #[serde(default)]
    pub file_id: Option<String>,
    #[serde(default)]
    pub removed: bool,
    #[serde(default)]
    pub file: Option<File>,
}

impl Change {
    pub fn about_shared_drives(&self) -> bool {
        self.change_type.as_deref() == Some("drive")
    }
}

/// What changed since `token`, and the token to ask from next time.
pub fn changes(access: &str, token: &str) -> Result<(Vec<Change>, String)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Page {
        #[serde(default)]
        changes: Vec<Change>,
        next_page_token: Option<String>,
        new_start_page_token: Option<String>,
    }
    let fields = format!(
        "nextPageToken,newStartPageToken,changes(changeType,fileId,removed,file({FILE_FIELDS}))"
    );
    let mut changes = Vec::new();
    let mut token = token.to_owned();
    loop {
        let answer: Page = get(
            access,
            &format!("{API}/changes"),
            &[
                ("pageToken", token.as_str()),
                ("fields", fields.as_str()),
                ("pageSize", PAGE),
                ("supportsAllDrives", "true"),
                ("includeItemsFromAllDrives", "true"),
                ("includeRemoved", "true"),
            ],
        )?;
        changes.extend(answer.changes);
        match (answer.next_page_token, answer.new_start_page_token) {
            (Some(next), _) => token = next,
            (None, Some(start)) => return Ok((changes, start)),
            (None, None) => bail!("the answer doesn't say where the changes continue"),
        }
    }
}

/// Saves the document `id` as one of `types` to `to`.
pub fn export(access: &str, id: &str, types: &[&str], to: &Path) -> Result<()> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Links {
        #[serde(default)]
        export_links: HashMap<String, String>,
    }
    let links: Links = get(
        access,
        &format!("{API}/files/{id}"),
        &[("fields", "exportLinks"), ("supportsAllDrives", "true")],
    )?;
    let link = types
        .iter()
        .find_map(|wanted| links.export_links.get(*wanted))
        .ok_or_else(|| Error::Failed(t!(L10N, "document-format")))?;
    let mut answer = answered(
        transfers()
            .get(link)
            .config()
            .http_status_as_error(false)
            .build()
            .header("Authorization", &bearer(access))
            .call(),
    )?;
    let mut disk = Disk::create(to)?;
    io::copy(
        &mut answer.body_mut().with_config().limit(u64::MAX).reader(),
        &mut disk,
    )?;
    disk.sync_all()?;
    Ok(())
}

pub fn rename(access: &str, id: &str, name: &str) -> Result<File> {
    patch(access, id, json!({"name": name}))
}

pub fn trash(access: &str, id: &str) -> Result<File> {
    patch(access, id, json!({"trashed": true}))
}

/// Lets anyone with the link see `id`.
pub fn share(access: &str, id: &str) -> Result<()> {
    answered(
        http()
            .post(&format!("{API}/files/{id}/permissions"))
            .config()
            .http_status_as_error(false)
            .build()
            .header("Authorization", &bearer(access))
            .query("supportsAllDrives", "true")
            .send_json(json!({"role": "reader", "type": "anyone"})),
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use luft_accounts::types::{DocumentKind, ExportFormat};

    use super::{File, export_type, kind};

    fn file(mime: &str, shortcut: Option<(&str, &str)>) -> File {
        serde_json::from_value(serde_json::json!({
            "id": "a",
            "name": "Plan",
            "mimeType": mime,
            "shortcutDetails": shortcut.map(|(target, mime)| serde_json::json!({"targetId": target, "targetMimeType": mime})),
        }))
        .unwrap()
    }

    #[test]
    fn folders_and_files_are_not_documents() {
        assert_eq!(kind("application/vnd.google-apps.folder"), None);
        assert_eq!(kind("application/pdf"), None);
        assert_eq!(
            kind("application/vnd.google-apps.jam"),
            Some(DocumentKind::Other)
        );
    }

    #[test]
    fn shortcuts_open_what_they_lead_to() {
        let sheet = file(
            "application/vnd.google-apps.shortcut",
            Some(("b", "application/vnd.google-apps.spreadsheet")),
        );
        assert_eq!(sheet.document(), Some((DocumentKind::Spreadsheet, "b")));
        let pdf = file(
            "application/vnd.google-apps.shortcut",
            Some(("c", "application/pdf")),
        );
        assert_eq!(pdf.document(), None);
    }

    #[test]
    fn each_kind_saves_only_as_what_it_offers() {
        assert_eq!(
            export_type(DocumentKind::Document, ExportFormat::Office)
                .unwrap()
                .1,
            "docx"
        );
        assert_eq!(
            export_type(DocumentKind::Spreadsheet, ExportFormat::Csv)
                .unwrap()
                .1,
            "csv"
        );
        assert!(export_type(DocumentKind::Document, ExportFormat::Csv).is_none());
        assert!(export_type(DocumentKind::Form, ExportFormat::Pdf).is_none());
    }
}
