use std::sync::Arc;

use luft_dbus_macros::introspect;
use luft_keyring_vault::SshPrivate;
use luft_keyring_wire::Chip;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{fdo, interface};

use super::{PATH, confirmed, yours};
use crate::daemon::Daemon;
use crate::services::ssh::{
    fingerprint, generate_ed25519, generate_hybrid, generate_in_chip, kind, openssh_line,
    socket_path,
};

pub struct Ssh {
    pub daemon: Arc<Daemon>,
}

type Key = (String, String, String, bool, bool, u64);

impl Daemon {
    pub async fn ssh_changed(&self) {
        if let Ok(ssh) = self
            .connection
            .object_server()
            .interface::<_, Ssh>(PATH)
            .await
        {
            let _ = Ssh::changed(ssh.signal_emitter()).await;
        }
    }

    async fn edit_key(
        &self,
        wanted: &str,
        change: impl FnOnce(&mut Vec<luft_keyring_vault::SshKey>, usize),
    ) -> fdo::Result<()> {
        let mut keyring = self.keyring.lock().await;
        keyring
            .edit(|contents| {
                let position = contents
                    .ssh
                    .iter()
                    .position(|key| fingerprint(&key.public) == wanted)?;
                change(&mut contents.ssh, position);
                Some(())
            })
            .map_err(|error| fdo::Error::Failed(error.to_string()))?
            .ok_or_else(|| fdo::Error::InvalidArgs("No such key".into()))
    }
}

#[introspect]
#[interface(name = "com.lantharos.Keyring1.Ssh")]
impl Ssh {
    async fn keys(&self, #[zbus(header)] header: Header<'_>) -> fdo::Result<Vec<Key>> {
        yours(&self.daemon, &header).await?;
        let keyring = self.daemon.keyring.lock().await;
        let Some(view) = keyring.view() else {
            return Ok(Vec::new());
        };
        Ok(view
            .ssh
            .iter()
            .map(|key| {
                let chip = matches!(key.private, SshPrivate::Chip { .. });
                (
                    fingerprint(&key.public),
                    key.comment.clone(),
                    kind(&key.public).to_owned(),
                    chip,
                    key.confirm,
                    key.added,
                )
            })
            .collect())
    }

    async fn generate(
        &self,
        name: String,
        kind: &str,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        yours(&self.daemon, &header).await?;
        let key = match kind {
            "ed25519" => generate_ed25519(name),
            "mldsa44-ed25519" => generate_hybrid(name),
            "chip" => generate_in_chip(name).await.map_err(fdo::Error::Failed)?,
            _ => {
                return Err(fdo::Error::InvalidArgs(format!(
                    "No such kind of key: {kind}"
                )));
            }
        };
        let made = fingerprint(&key.public);
        self.daemon
            .keyring
            .lock()
            .await
            .edit(|contents| contents.ssh.push(key))
            .map_err(|error| fdo::Error::Failed(error.to_string()))?;
        self.daemon.ssh_changed().await;
        Ok(made)
    }

    async fn public_key(
        &self,
        fingerprint_wanted: &str,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<String> {
        yours(&self.daemon, &header).await?;
        let keyring = self.daemon.keyring.lock().await;
        keyring
            .view()
            .and_then(|view| {
                view.ssh
                    .iter()
                    .find(|key| fingerprint(&key.public) == fingerprint_wanted)
            })
            .map(openssh_line)
            .ok_or_else(|| fdo::Error::InvalidArgs("No such key".into()))
    }

    async fn set_confirm(
        &self,
        fingerprint_wanted: &str,
        confirm: bool,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<()> {
        if confirm {
            yours(&self.daemon, &header).await?;
        } else {
            confirmed(
                &self.daemon,
                &header,
                "let an SSH key sign without asking you",
            )
            .await?;
        }
        self.daemon
            .edit_key(fingerprint_wanted, |keys, position| {
                keys[position].confirm = confirm
            })
            .await?;
        self.daemon.ssh_changed().await;
        Ok(())
    }

    async fn remove(
        &self,
        fingerprint_wanted: &str,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<()> {
        confirmed(&self.daemon, &header, "delete an SSH key").await?;
        self.daemon
            .edit_key(fingerprint_wanted, |keys, position| {
                drop(keys.remove(position))
            })
            .await?;
        self.daemon.ssh_changed().await;
        Ok(())
    }

    async fn unloaded(&self, #[zbus(header)] header: Header<'_>) -> fdo::Result<Vec<String>> {
        yours(&self.daemon, &header).await?;
        let keyring = self.daemon.keyring.lock().await;
        Ok(keyring
            .view()
            .map_or(&[][..], |view| &view.ssh)
            .iter()
            .filter(|key| !self.daemon.ssh.is_loaded(&key.public))
            .map(|key| fingerprint(&key.public))
            .collect())
    }

    async fn set_loaded(
        &self,
        fingerprint_wanted: &str,
        loaded: bool,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<()> {
        yours(&self.daemon, &header).await?;
        let public = {
            let keyring = self.daemon.keyring.lock().await;
            keyring
                .view()
                .and_then(|view| {
                    view.ssh
                        .iter()
                        .find(|key| fingerprint(&key.public) == fingerprint_wanted)
                })
                .map(|key| key.public.clone())
                .ok_or_else(|| fdo::Error::InvalidArgs("No such key".into()))?
        };
        self.daemon.ssh.set_loaded(&public, loaded);
        self.daemon.ssh_changed().await;
        Ok(())
    }

    #[zbus(property)]
    fn socket(&self) -> String {
        socket_path().display().to_string()
    }

    #[zbus(property)]
    async fn chip_keys(&self) -> bool {
        self.daemon
            .chip
            .lock()
            .await
            .as_ref()
            .is_some_and(|status| status.chip == Chip::Ready)
    }

    #[zbus(signal)]
    async fn changed(emitter: &SignalEmitter<'_>) -> zbus::Result<()>;
}
