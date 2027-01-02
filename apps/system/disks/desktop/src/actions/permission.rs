use luft_trust::drives::{Leave, ask_to_change};

use crate::udisks::{self, BLOCK, CANCELLED};

/// Asks for an administrator's password once, for everything that's done until this is dropped.
pub(crate) async fn ask() -> Result<Leave, String> {
    ask_to_change().await?.ok_or_else(|| CANCELLED.to_owned())
}

/// Asks only when `block` is on a drive that's part of the computer, since anyone may change the
/// others.
pub(crate) async fn ask_over(block: &str) -> Result<Option<Leave>, String> {
    let guarded = udisks::objects()
        .await?
        .get(block, BLOCK)
        .and_then(|block| block.get("HintSystem"))
        .unwrap_or(true);
    if guarded {
        ask().await.map(Some)
    } else {
        Ok(None)
    }
}

/// What came of something, or `None` when somebody declined to give a password for it or stopped
/// it.
pub fn unless_declined<T>(result: Result<T, String>) -> Result<Option<T>, String> {
    match result {
        Err(error) if error == CANCELLED => Ok(None),
        result => result.map(Some),
    }
}
