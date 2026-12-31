use std::io::Result;

use luft_variant::signing::{SIGNERS, starts};
use serde_json::Value;

const LABELS: &str = "/config/Labels";

pub const NEW_KEY: &str = "Luft's Secure Boot key changed. Add the new one in Settings, under Secure Boot, to keep getting updates.";

pub fn supported(config: Option<&Value>) -> Result<bool> {
    let labels = config.and_then(|config| config.pointer(LABELS));
    let signers: Vec<String> = SIGNERS
        .iter()
        .filter_map(|label| Some(labels?.get(label)?.as_str()?.to_owned()))
        .collect();
    starts(&signers)
}
