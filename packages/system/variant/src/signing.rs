use std::io::{Error, Result};
use std::process::Command;

/// The labels in which an image names the Secure Boot keys its boot menu and its startup image
/// are signed with, by the SHA-256 of their certificates.
pub const SIGNERS: [&str; 2] = ["com.lantharos.boot-menu-keys", "com.lantharos.startup-keys"];

/// Whether Secure Boot on this computer starts an image, going by the values of its `SIGNERS`
/// labels. An image without them is signed with the key every computer has.
pub fn starts(signers: &[String]) -> Result<bool> {
    if signers.is_empty() {
        return Ok(true);
    }
    let answer = Command::new("trustctl")
        .args(["secure-boot", "starts"])
        .args(signers)
        .output()?;
    if !answer.status.success() {
        return Err(Error::other(
            String::from_utf8_lossy(&answer.stderr).trim().to_owned(),
        ));
    }
    Ok(answer.stdout.trim_ascii() == b"yes")
}
