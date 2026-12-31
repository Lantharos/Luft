mod crypto;
pub mod pcsc;
mod token;

use std::time::{Duration, Instant};

pub use crypto::{issued_by, random};
pub use token::{Error, Found, inserted, new_wrap, prove};

/// The cards in the readers, waiting for one when there is none yet, for as
/// long as `patience` lasts.
pub fn awaited(patience: Duration) -> Result<Vec<Found>, Error> {
    let started = Instant::now();
    loop {
        let readers = pcsc::Readers::connect();
        let seen = readers.as_ref().and_then(pcsc::Readers::seen);
        let cards = inserted().unwrap_or_default();
        let left = patience.saturating_sub(started.elapsed());
        if !cards.is_empty() || left.is_zero() {
            return Ok(cards);
        }
        let (Some(readers), Some(seen)) = (readers, seen) else {
            return Err(Error::Failed("couldn't reach pcscd".into()));
        };
        readers.wait_for_change(&seen, left);
    }
}
