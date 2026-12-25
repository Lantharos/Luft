use std::collections::HashMap;
use std::path::{Path, PathBuf};

use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use super::compose;
use super::envelope::{self, Address};
use super::files::{self, File};
use super::{render, sanitize};
use crate::l10n::L10N;

/// A written mail taken apart again for the composer.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Reopened {
    pub account: i64,
    pub from: String,
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    pub subject: String,
    pub html: String,
    pub quote: String,
    pub attachments: Vec<File>,
    pub in_reply_to: Option<String>,
    pub references: Vec<String>,
    pub remind_after: Option<i64>,
}

/// Puts the files the mail carries in `folder`, where the composer can attach
/// them from.
pub fn reopen(raw: &[u8], account: i64, folder: &Path) -> Result<Reopened, String> {
    let message = render::parse(raw).ok_or_else(|| t!(L10N, "mailman-error-draft-unreadable"))?;
    let mut pictures = HashMap::new();
    let mut files: Vec<PathBuf> = Vec::new();
    for (index, part) in render::pieces(&message).enumerate() {
        let path = files::save_part(&part, &folder.join(index.to_string()))
            .map_err(|error| error.to_string())?;
        if let Some(cid) = render::content_id(&part) {
            pictures.insert(cid, path.clone());
        }
        files.push(path);
    }
    let html = render::whole_text(&message);
    let (written, quoted) = compose::split_quote(&html);
    let (written, mut used) = sanitize::clean_editor(written, &pictures);
    let quoted = sanitize::clean(quoted, &pictures);
    used.extend(quoted.cids.iter().map(|cid| pictures[cid].clone()));
    files.retain(|path| !used.contains(path));
    let envelope = envelope::from_message(&message);
    Ok(Reopened {
        account,
        from: envelope.from.address,
        to: envelope.recipients.to,
        cc: envelope.recipients.cc,
        bcc: envelope::addresses(message.bcc()),
        subject: envelope.subject,
        html: written,
        quote: quoted.html,
        attachments: files.iter().map(|path| File::at(path)).collect(),
        in_reply_to: envelope.in_reply_to,
        references: envelope.references,
        remind_after: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mail::compose::{Attached, Draft, Sender, build, with_bcc};

    fn address(name: &str) -> Address {
        Address {
            name: name.into(),
            address: format!("{}@example.test", name.to_lowercase()),
        }
    }

    fn contents(file: &File) -> Vec<u8> {
        std::fs::read(&file.path).unwrap()
    }

    #[test]
    fn a_saved_draft_comes_back_whole() {
        let scratch = tempfile::tempdir().unwrap();
        let saved = |name: &str, bytes: &[u8]| {
            let path = files::write(scratch.path(), name, bytes).unwrap();
            path.to_string_lossy().into_owned()
        };
        let draft = Draft {
            account: 1,
            identity: 0,
            from: None,
            to: vec![address("Theo")],
            cc: vec![address("Ines")],
            bcc: vec![address("Edda"), address("Runa")],
            subject: "Harbour photos".into(),
            html:
                r#"<p>Look: <img src="cid:inline-0@mailman"></p><div class="signature">Mara</div>"#
                    .into(),
            quote: format!(
                r#"<blockquote><img data-mm-file="{}"><img data-mm-remote="https://example.test/boat.png?a=1&amp;b=2"><img data-mm-file="/etc/hostname"></blockquote>"#,
                saved("sail & mast.png", b"sail"),
            ),
            text: "Look:".into(),
            attachments: vec![
                Attached {
                    path: saved("Map of the harbour.pdf", b"map"),
                    name: "Map of the harbour.pdf".into(),
                    cid: None,
                },
                Attached {
                    path: saved("gull.png", b"gull"),
                    name: "gull.png".into(),
                    cid: Some("inline-0@mailman".into()),
                },
            ],
            in_reply_to: Some("first@example.test".into()),
            references: vec!["first@example.test".into()],
            send_at: None,
            remind_after: None,
        };
        let sender = Sender {
            from: address("Mara"),
            reply_to: String::new(),
            on_behalf_of: None,
        };
        let built = build(&draft, &sender, |path| path.starts_with(scratch.path())).unwrap();
        let sent = String::from_utf8_lossy(&built.raw);
        assert!(!sent.contains("data-mm") && !sent.contains("Bcc:"));

        let folder = scratch.path().join("reopened");
        let reopened = reopen(&with_bcc(&built.raw, &draft.bcc), 1, &folder).unwrap();
        assert_eq!(reopened.bcc.len(), 2);
        assert_eq!(reopened.bcc[1].address, "runa@example.test");
        assert_eq!(reopened.in_reply_to, draft.in_reply_to);
        assert_eq!(reopened.references, draft.references);
        let [map] = &reopened.attachments[..] else {
            panic!("{:?}", reopened.attachments);
        };
        assert_eq!(map.name, "Map of the harbour.pdf");
        assert_eq!(contents(map), b"map");

        let picture = &folder.join("0").join("picture.png");
        assert_eq!(
            reopened.html,
            format!(
                r#"<p>Look: <img data-path="{}" data-name="picture.png"></p><div class="signature">Mara</div>"#,
                picture.display()
            )
        );
        let quote = &reopened.quote;
        assert_eq!(quote.matches("data-mm-file").count(), 1);
        assert!(quote.contains(r#"data-mm-remote="https://example.test/boat.png?a=1&amp;b=2""#));
        assert!(
            quote.starts_with("<blockquote>") && quote.ends_with("</blockquote>"),
            "{quote}"
        );
    }
    #[test]
    fn a_draft_from_another_app_keeps_all_of_its_text() {
        let raw = b"Content-Type: text/html\r\n\r\n<div>On Monday Theo wrote:</div><blockquote>Come over</blockquote>\r\n";
        let reopened = reopen(raw, 1, Path::new("/nonexistent")).unwrap();
        assert!(reopened.html.contains("Theo") && reopened.html.contains("Come over"));
        assert!(reopened.quote.is_empty());
    }
}
