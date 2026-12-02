use std::path::PathBuf;

use age::secrecy::SecretString;
use age::{Recipient, pq, scrypt};
use luft_app::portal::{FileChooser, uri_path};
use luft_app::recovery::Sheet;
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;
use zeroize::Zeroizing;

use crate::encryption::files::{self, failed};
use crate::encryption::identity;
use crate::encryption::unlocking::{Opener, Unlocking};
use crate::l10n::L10N;

#[derive(Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ShareTo {
    Password { password: String },
    Person { recipient: String },
}

#[derive(Deserialize, Type)]
pub struct Sharing {
    path: String,
    unlocking: Option<Unlocking>,
    to: ShareTo,
}

pub async fn share(
    Sharing {
        path,
        unlocking,
        to,
    }: Sharing,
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

pub async fn my_key() -> Result<String, String> {
    identity::recipient().await
}

pub async fn save_recovery_key(key: String) -> Result<bool, String> {
    let key = Zeroizing::new(key);
    let explanation = t!(L10N, "rover-recovery-sheet");
    Sheet {
        key: &key,
        name: t!(L10N, "rover-recovery-sheet-name"),
        explanation: &[&explanation],
    }
    .save(&t!(L10N, "rover-recovery-file-name"))
    .await
}

pub async fn print_recovery_key(key: String) -> Result<bool, String> {
    let key = Zeroizing::new(key);
    let explanation = t!(L10N, "rover-recovery-sheet");
    Sheet {
        key: &key,
        name: t!(L10N, "rover-recovery-sheet-name"),
        explanation: &[&explanation],
    }
    .print()
    .await
}
