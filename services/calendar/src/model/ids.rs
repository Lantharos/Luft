use rand::RngExt;
use sha2::{Digest, Sha256};

pub const LOCAL: &str = "local";

pub fn random() -> String {
    let bytes: [u8; 16] = rand::rng().random();
    hex(&bytes)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The same id for an account's calendar every time it's found.
pub fn of_remote(account: &str, remote: &str) -> String {
    hex(&Sha256::digest(format!("{account}\n{remote}").as_bytes())[..8])
}

/// An event's id: its calendar, the slot of its rule an occurrence is in when it
/// repeats, and what its calendar knows it by.
pub fn event(calendar: &str, slot: Option<i64>, uid: &str) -> String {
    let slot = slot.map(|slot| slot.to_string()).unwrap_or_default();
    format!("{calendar}:{slot}:{uid}")
}

pub struct EventId<'a> {
    pub calendar: &'a str,
    pub slot: Option<i64>,
    pub uid: &'a str,
}

pub fn parse_event(id: &str) -> Option<EventId<'_>> {
    let mut parts = id.splitn(3, ':');
    Some(EventId {
        calendar: parts.next()?,
        slot: match parts.next()? {
            "" => None,
            slot => Some(slot.parse().ok()?),
        },
        uid: parts.next().filter(|uid| !uid.is_empty())?,
    })
}
