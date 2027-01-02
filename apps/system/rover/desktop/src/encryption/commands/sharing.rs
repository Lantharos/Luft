use std::path::{Path, PathBuf};

use age::secrecy::SecretString;
use age::{Recipient, pq, scrypt};
use luft_app::portal::{FileChooser, uri_path};
use luft_app::recovery::Sheet;
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;
use zeroize::Zeroizing;

use crate::encryption::files::{self, failed};
use crate::encryption::unlocking::{Opener, Unlocking};
use crate::encryption::{identity, vault};
use crate::l10n::L10N;

#[derive(Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ShareTo {
    Password { password: String },
    Person { recipient: String },
}

pub async fn share(
    path: String,
    unlocking: Option<Unlocking>,
    to: ShareTo,
) -> Result<bool, String> {
    crate::encryption::keep_from_dumps();
    let opener = match unlocking {
        Some(unlocking) => Some(Opener::new(unlocking).await?),
        None => None,
    };
    let source = PathBuf::from(&path);
    let name = if files::is_locked(&source) {
        source.clone()
    } else {
        files::locked_name(&source)
    };
    let name = name
        .file_name()
        .map(|name| name.to_string_lossy().into_owned());
    let title = t!(L10N, "rover-encryption-share-title");
    let Some(uri) = FileChooser {
        title: &title,
        current_name: name.as_deref(),
        current_folder: source.parent(),
        ..FileChooser::default()
    }
    .save()
    .await?
    else {
        return Ok(false);
    };
    let target = uri_path(&uri).ok_or_else(|| t!(L10N, "rover-encryption-share-nowhere"))?;
    let recipient = recipient(to)?;
    tokio::task::spawn_blocking(move || {
        let (written, temporary) = files::beside(&target)?;
        let shared = files::share(&source, opener.as_ref(), recipient.as_ref(), written)
            .and_then(|()| std::fs::rename(&temporary, &target).map_err(failed));
        if shared.is_err() {
            let _ = std::fs::remove_file(&temporary);
        }
        shared.map(|()| true)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[expect(deprecated, reason = "people share their classic age keys too")]
fn recipient(to: ShareTo) -> Result<Box<dyn Recipient + Send>, String> {
    match to {
        ShareTo::Password { password } => Ok(Box::new(scrypt::Recipient::new(SecretString::from(
            password,
        )))),
        ShareTo::Person { recipient } => {
            let recipient = recipient.trim();
            if let Ok(recipient) = recipient.parse::<pq::Recipient>() {
                return Ok(Box::new(recipient));
            }
            recipient
                .parse::<age::x25519::Recipient>()
                .map(|recipient| Box::new(recipient) as Box<dyn Recipient + Send>)
                .map_err(|_| t!(L10N, "rover-encryption-not-a-key"))
        }
    }
}

/// The key other people encrypt files to for whoever is signed in.
pub async fn my_key() -> Result<String, String> {
    crate::encryption::keep_from_dumps();
    identity::recipient().await
}

/// Where a recovery key went, and whether that's beside what it opens.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedKey {
    saved: bool,
    beside_what_it_opens: bool,
}

fn sheet(key: &str) -> Sheet<'_> {
    Sheet {
        key,
        title: t!(L10N, "rover-recovery-title"),
        subject: t!(L10N, "rover-recovery-subject"),
        explanation: t!(L10N, "rover-recovery-explanation"),
    }
}

/// Saves a recovery key, starting in Documents, and says when the place
/// chosen is beside or inside what the key opens, where it protects nothing.
pub async fn save_recovery_key(key: String, opens: Vec<String>) -> Result<SavedKey, String> {
    crate::encryption::keep_from_dumps();
    let key = Zeroizing::new(key);
    let start = dirs::document_dir().or_else(dirs::home_dir);
    let saved = sheet(&key)
        .save(
            &t!(L10N, "rover-recovery-save"),
            &t!(L10N, "rover-recovery-file-name"),
            start.as_deref(),
            &t!(L10N, "rover-recovery-not-saved"),
        )
        .await?;
    Ok(SavedKey {
        beside_what_it_opens: saved.as_deref().is_some_and(|saved| beside(saved, &opens)),
        saved: saved.is_some(),
    })
}

fn beside(saved: &Path, opens: &[String]) -> bool {
    let near = |item: &Path| {
        saved.parent() == item.parent()
            || saved.starts_with(item)
            || saved.starts_with(vault::locked_name(item))
    };
    opens.iter().any(|item| near(Path::new(item)))
        || vault::open_folders()
            .iter()
            .any(|folder| saved.starts_with(folder))
}

pub async fn print_recovery_key(key: String) -> Result<bool, String> {
    crate::encryption::keep_from_dumps();
    let key = Zeroizing::new(key);
    sheet(&key)
        .print(&t!(L10N, "rover-recovery-not-printed"))
        .await
}
