//! Tells the person when what they changed in an opened file didn't end up where
//! they expect it, since a holder has no window to say it in.

use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

use luft_i18n::t;
use tokio::time::timeout;
use zbus::{Connection, Variant};

use super::Kept;
use crate::encryption::files;
use crate::files::text::name_of;
use crate::l10n::L10N;

const NOTIFICATIONS: &str = "org.freedesktop.Notifications";
const NOTIFICATIONS_PATH: &str = "/org/freedesktop/Notifications";
const ROVER: &str = "com.lantharos.rover";
const PATIENCE: Duration = Duration::from_secs(5);

/// While the file is still open, so saving again can put it right.
pub async fn not_saved(connection: &Connection, encrypted: &Path, reason: &str) {
    let name = name_of(&files::unlocked_name(encrypted));
    show(
        connection,
        &t!(L10N, "rover-encryption-unsaved", name = name),
        &t!(
            L10N,
            "rover-encryption-unsaved-open",
            reason = reason.to_owned()
        ),
    )
    .await;
}

/// Once the file was closed.
pub async fn closed(connection: &Connection, encrypted: &Path, kept: &Result<Kept, String>) {
    let name = name_of(&files::unlocked_name(encrypted));
    let (summary, body) = match kept {
        Ok(Kept::InPlace) => return,
        Ok(Kept::Beside(path)) => (
            t!(L10N, "rover-encryption-beside", name = name),
            t!(
                L10N,
                "rover-encryption-beside-where",
                copy = name_of(&files::unlocked_name(path))
            ),
        ),
        Err(reason) => (
            t!(L10N, "rover-encryption-unsaved", name = name),
            t!(
                L10N,
                "rover-encryption-unsaved-closed",
                reason = reason.clone()
            ),
        ),
    };
    show(connection, &summary, &body).await;
}

async fn show(connection: &Connection, summary: &str, body: &str) {
    let hints = HashMap::from([("desktop-entry", Variant::from(ROVER))]);
    let actions: [&str; 0] = [];
    let notification = (
        "Rover",
        0u32,
        ROVER,
        summary,
        body,
        actions.as_slice(),
        hints,
        -1i32,
    );
    let shown = connection.call_method(
        Some(NOTIFICATIONS),
        NOTIFICATIONS_PATH,
        Some(NOTIFICATIONS),
        "Notify",
        &notification,
    );
    if !matches!(timeout(PATIENCE, shown).await, Ok(Ok(_))) {
        eprintln!("Couldn't show a notification");
    }
}
