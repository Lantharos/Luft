use rand::RngExt;
use sha2::{Digest, Sha256};

pub const LOCAL: &str = "local";

pub fn random() -> String {
    let bytes: [u8; 8] = rand::rng().random();
    hex(&bytes)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The same id for an account's calendar every time it's found.
pub fn of_remote(account: &str, remote: &str) -> String {
    hex(&Sha256::digest(format!("{account}\n{remote}").as_bytes())[..8])
}

/// An occurrence's id: its calendar, when it starts and the event it belongs to.
pub fn event(calendar: &str, start: i64, uid: &str) -> String {
    format!("{calendar}:{start}:{uid}")
}

pub struct EventId<'a> {
    pub calendar: &'a str,
    pub start: i64,
    pub uid: &'a str,
}

pub fn parse_event(id: &str) -> Option<EventId<'_>> {
    let mut parts = id.splitn(3, ':');
    Some(EventId {
        calendar: parts.next()?,
        start: parts.next()?.parse().ok()?,
        uid: parts.next().filter(|uid| !uid.is_empty())?,
    })
}
