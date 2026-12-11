//! The machines service, as the page sees it: what changed, as it changes,
//! and pictures of the machines' screens as `data:` URLs.

pub mod host;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use futures_util::StreamExt;
use luft_app::Events;
use luft_machines::client::{self, Refused, Signal};

use crate::events::{MACHINE_CHANGED, MACHINE_REMOVED, THUMBNAIL_CHANGED};

pub fn said(refused: Refused) -> String {
    refused.to_string()
}

/// Passes the service's signals on to the page while the app runs.
pub async fn forward(events: Events) {
    let mut signals = match client::signals().await {
        Ok(signals) => Box::pin(signals),
        Err(refused) => return eprintln!("terrarium: can't follow the machines: {refused}"),
    };
    while let Some(signal) = signals.next().await {
        match signal {
            Signal::Changed(machine) => events.emit(MACHINE_CHANGED, *machine),
            Signal::Removed(id) => events.emit(MACHINE_REMOVED, id),
            Signal::Thumbnail(id) => events.emit(THUMBNAIL_CHANGED, id),
        };
    }
}

pub fn picture(png: &[u8]) -> Option<String> {
    (!png.is_empty()).then(|| format!("data:image/png;base64,{}", STANDARD.encode(png)))
}
