use std::sync::Arc;

use luft_disks::resize;
use luft_i18n::t;
use luft_trust::drives::Leave;
use serde::Deserialize;
use tokio::sync::Mutex;

use crate::actions::hold::Hold;
use crate::actions::{encryption, permission};
use crate::l10n::L10N;

/// An encrypted partition that's going to be resized, and the passphrase typed for it.
#[derive(Deserialize)]
pub struct Opening {
    block: String,
    passphrase: Option<String>,
}

/// What a plan needs from beginning to end.
struct Kept {
    _leave: Option<Leave>,
    _hold: Hold,
}

/// The plan that's being carried out.
#[derive(Clone, Default)]
pub struct Underway(Arc<Mutex<Option<Kept>>>);

impl Underway {
    /// Gets ready to change `blocks`. Reading or writing a drive from end to end takes a password
    /// on any of them. Returns the encrypted partition whose passphrase is wrong, if there's one.
    pub async fn begin(
        &self,
        blocks: &[String],
        copies: bool,
        encrypted: Vec<Opening>,
    ) -> Result<Option<String>, String> {
        let leave = if copies {
            Some(permission::ask().await?)
        } else {
            permission::ask_over(blocks).await?
        };
        for Opening { block, passphrase } in encrypted {
            let passphrase = encryption::passphrase_for(&block, passphrase).await;
            if !resize::encrypted::opens(&block, &passphrase).await? {
                return Ok(Some(block));
            }
        }
        *self.0.lock().await = Some(Kept {
            _leave: leave,
            _hold: Hold::take(&t!(L10N, "disks-hold-changing")).await,
        });
        Ok(None)
    }

    pub async fn end(&self) {
        *self.0.lock().await = None;
    }
}
