use std::fs;

use crate::Error;
use crate::signed::fingerprint;

const MACHINE_ID: &str = "/etc/machine-id";
const PURPOSE: &str = "com.lantharos.Organization";

/// The id an organization names this computer by in a release file. It comes from the
/// machine id, which it doesn't reveal.
pub fn computer() -> Result<String, Error> {
    let machine = fs::read_to_string(MACHINE_ID)?;
    Ok(fingerprint(
        format!("{PURPOSE}:{}", machine.trim()).as_bytes(),
    ))
}
