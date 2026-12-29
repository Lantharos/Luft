use zbus::object_server::InterfaceRef;

use super::interface::Trust;

/// Says anew whether the disk is protected as the policy requires, each time the policy changes.
pub async fn follow(trust: &InterfaceRef<Trust>) -> anyhow::Result<()> {
    let mut policy = luft_policy::Follow::start()?;
    loop {
        policy.changed().await?;
        let changed = trust.get().await;
        changed.forget_status();
        changed.disk_changed(trust.signal_emitter()).await?;
    }
}
