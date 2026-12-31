//! How long an unlocked folder waits unused before it locks itself.

use std::time::Duration;

use luft_app::settings;
use serde_json::{Map, Value};

const FILE: &str = "rover/settings.json";
const MINUTES: &str = "vaultIdleMinutes";

pub fn minutes() -> u32 {
    settings::load::<Map<String, Value>>(FILE)
        .and_then(|kept| kept.get(MINUTES)?.as_u64())
        .and_then(|minutes| minutes.try_into().ok())
        .unwrap_or(0)
}

pub fn set(minutes: u32) -> Result<(), String> {
    let mut kept: Map<String, Value> = settings::load(FILE).unwrap_or_default();
    kept.insert(MINUTES.to_owned(), minutes.into());
    settings::save(FILE, &kept)
}

pub fn limit() -> Option<Duration> {
    let minutes = minutes();
    (minutes > 0).then(|| Duration::from_secs(u64::from(minutes) * 60))
}
