use luft_trust::drives::{Leave, ask_to_change};

use crate::udisks::{self, BLOCK, CANCELLED};

/// Asks for an administrator's password once, for everything that's done until this is dropped.
pub async fn ask() -> Result<Leave, String> {
    ask_to_change().await?.ok_or_else(|| CANCELLED.to_owned())
}

/// Asks only when one of `blocks` is on a drive that's part of the computer, since anyone may
/// change the others.
pub async fn ask_over(blocks: &[String]) -> Result<Option<Leave>, String> {
    let objects = udisks::objects().await?;
    let guarded = blocks.iter().any(|block| {
        objects
            .get(block, BLOCK)
            .and_then(|block| block.get("HintSystem"))
            .unwrap_or(true)
    });
    if guarded {
        ask().await.map(Some)
    } else {
        Ok(None)
    }
}
