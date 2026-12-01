use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};
use luft_policy::{ManagedWifi, Policy};
use sha2::{Digest, Sha256};

use crate::{remove, run};

const CONNECTIONS: &str = "/run/NetworkManager/system-connections";
const CERTIFICATES: &str = "/etc/pki/ca-trust/source/anchors";
const PREFIX: &str = "luft-policy-";
const NETWORK_MANAGER: &str = "NetworkManager.service";

fn slug(name: &str) -> String {
    name.chars()
        .map(|letter| {
            if letter.is_ascii_alphanumeric() {
                letter.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect()
}

fn uuid(name: &str) -> String {
    let hex: String = Sha256::digest(name.as_bytes())[..16]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!(
        "{}-{}-{}-{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..]
    )
}

fn wifi(network: &ManagedWifi) -> String {
    let name = &network.name;
    let security = network
        .password
        .as_ref()
        .map_or_else(String::new, |password| {
            format!("\n[wifi-security]\nkey-mgmt=wpa-psk\npsk={password}\n")
        });
    format!(
        "[connection]\nid={name}\nuuid={}\ntype=wifi\n\n[wifi]\nmode=infrastructure\nssid={name}\nhidden={}\n{security}\n[ipv4]\nmethod=auto\n\n[ipv6]\nmethod=auto\n",
        uuid(name),
        network.hidden,
    )
}

/// Makes the folder hold exactly `wanted`, by file name, among the files that start with
/// Luft's prefix, and says whether anything changed.
fn mirror(folder: &Path, wanted: &BTreeMap<String, String>, mode: u32) -> Result<bool> {
    let ours: Vec<PathBuf> = fs::read_dir(folder)
        .with_context(|| format!("Reading {}", folder.display()))?
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with(PREFIX))
        })
        .collect();
    let mut changed = false;
    for path in &ours {
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default();
        if !wanted.contains_key(name) {
            remove(path)?;
            changed = true;
        }
    }
    for (name, contents) in wanted {
        let path = folder.join(name);
        if fs::read_to_string(&path).is_ok_and(|current| &current == contents) {
            continue;
        }
        let staged = path.with_extension("new");
        OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(mode)
            .open(&staged)?
            .write_all(contents.as_bytes())?;
        fs::rename(&staged, &path)?;
        changed = true;
    }
    Ok(changed)
}

/// Sets up the Wi-Fi networks and other connections the policy hands out, for every account,
/// and tells NetworkManager, which reads them by itself when it starts.
pub fn connections(policy: &Policy) -> Result<()> {
    let network = &policy.network;
    let wanted: BTreeMap<String, String> = network
        .wifi
        .iter()
        .map(|network| (&network.name, wifi(network)))
        .chain(
            network
                .profiles
                .iter()
                .map(|profile| (&profile.name, profile.keyfile.clone())),
        )
        .map(|(name, contents)| (format!("{PREFIX}{}.nmconnection", slug(name)), contents))
        .collect();
    fs::create_dir_all(CONNECTIONS)?;
    let running = Command::new("systemctl")
        .args(["is-active", "--quiet", NETWORK_MANAGER])
        .status()?
        .success();
    if mirror(Path::new(CONNECTIONS), &wanted, 0o600)? && running {
        run("nmcli", &["connection", "reload"])?;
    }
    Ok(())
}

/// Has every program trust the certificate authorities the policy names.
pub fn certificates(policy: &Policy) -> Result<()> {
    let wanted: BTreeMap<String, String> = policy
        .certificates
        .authorities
        .iter()
        .enumerate()
        .map(|(index, pem)| (format!("{PREFIX}{index}.pem"), format!("{}\n", pem.trim())))
        .collect();
    if mirror(Path::new(CERTIFICATES), &wanted, 0o644)? {
        run("update-ca-trust", &["extract"])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wifi_network_keeps_its_name_and_id_across_runs() {
        let network = ManagedWifi {
            name: "Acme Guest".into(),
            password: Some("hunter22".into()),
            hidden: true,
        };
        let keyfile = wifi(&network);
        assert_eq!(keyfile, wifi(&network));
        assert!(keyfile.contains("ssid=Acme Guest\nhidden=true\n"));
        assert!(keyfile.contains("key-mgmt=wpa-psk\npsk=hunter22\n"));
        assert_eq!(slug("Acme Guest/5G"), "acme-guest-5g");
    }
}
