use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use anyhow::{Context, Result};

use super::scratch::Scratch;
use super::secret::Secret;
use crate::disk::{login, unlock::generations};
use crate::system::firmware::efi;
use crate::system::host::command::Tool;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Protection {
    HostAndTpm,
    Host,
    Tpm,
    SignedStartup,
}

impl Protection {
    fn key(self) -> &'static str {
        match self {
            Self::HostAndTpm => "host+tpm2",
            Self::Host => "host",
            Self::Tpm | Self::SignedStartup => "tpm2",
        }
    }

    fn pcrs(self) -> &'static str {
        match self {
            Self::SignedStartup => "7",
            _ => "",
        }
    }

    fn signed_policy(self) -> Result<(String, &'static str)> {
        match self {
            Self::SignedStartup => {
                let generation = generations::checkable()?.pop_last().context(
                    "This computer's TPM can't check a key this system's startup image is signed with",
                )?;
                Ok((
                    generations::public_key(generation).display().to_string(),
                    "11",
                ))
            }
            _ => Ok((String::new(), "")),
        }
    }
}

fn systemd_creds() -> Tool {
    let tool = Tool::new("systemd-creds");
    match login::host_secret() {
        Some(secret) => tool.env("SYSTEMD_CREDENTIAL_SECRET", secret),
        None => tool,
    }
}

fn private(path: &Path) -> Result<()> {
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
    Ok(())
}

pub fn seal(name: &str, secret: &Secret, protection: Protection, path: &Path) -> Result<()> {
    let (public_key, signed_pcrs) = protection.signed_policy()?;
    systemd_creds()
        .arg("encrypt")
        .arg(format!("--name={name}"))
        .arg(format!("--with-key={}", protection.key()))
        .arg(format!("--tpm2-pcrs={}", protection.pcrs()))
        .arg(format!("--tpm2-public-key={public_key}"))
        .arg(format!("--tpm2-public-key-pcrs={signed_pcrs}"))
        .arg("-")
        .arg(path)
        .input(secret)
        .status()?;
    private(path)
}

pub fn unseal(name: &str, path: &Path) -> Result<Secret> {
    systemd_creds()
        .arg("decrypt")
        .arg(format!("--name={name}"))
        .arg(path)
        .arg("-")
        .output_bytes()
        .map(Secret::new)
}

/// Keeps a secret in the firmware for the start of a signed Luft on this computer.
pub fn keep_for_startup(name: &str, secret: &Secret) -> Result<()> {
    let scratch = Scratch::empty()?;
    let path = scratch.directory().join("sealed");
    seal(name, secret, Protection::SignedStartup, &path)?;
    efi::set_luft_variable(name, Some(&std::fs::read(path)?))?;
    Ok(())
}

pub fn kept_for_startup(name: &str) -> Option<Secret> {
    let sealed = efi::luft_variable(name)?;
    let scratch = Scratch::empty().ok()?;
    let path = scratch.write("sealed", &Secret::new(sealed)).ok()?;
    unseal(name, &path).ok()
}
