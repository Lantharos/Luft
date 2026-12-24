use futures_util::StreamExt;
use luft_i18n::t;

use crate::L10N;
use crate::context::Context;
use crate::shared::notify::{self, Notification, NotificationsProxy, Sound, URGENCY_NORMAL};

pub async fn start(context: &Context) -> zbus::Result<()> {
    let uid = rustix::process::getuid().as_raw();
    if !std::path::Path::new(&format!("/run/luft-recovery-request/{uid}")).is_file() {
        return Ok(());
    }
    let session = context.session.clone();
    tokio::spawn(async move {
        if let Err(error) = remind(&session).await {
            eprintln!("Could not show the recovery reminder: {error}");
        }
    });
    Ok(())
}

async fn remind(session: &zbus::Connection) -> zbus::Result<()> {
    notify::server_ready(session).await?;
    let proxy = NotificationsProxy::new(session).await?;
    let mut actions = proxy.receive_action_invoked().await?;
    let mut closed = proxy.receive_notification_closed().await?;
    let shown = Notification {
        app: &t!(L10N, "secure-boot-source"),
        icon: "security-high-symbolic",
        summary: &t!(L10N, "recovery-request-title"),
        body: &t!(L10N, "recovery-request-body"),
        actions: &[("default", "")],
        urgency: URGENCY_NORMAL,
        transient: false,
        sound: Sound::Usual,
        shows_when_locked: false,
    }
    .show(session, 0)
    .await?;
    loop {
        tokio::select! {
            Some(action) = actions.next() => {
                if action.args().is_ok_and(|args| args.id == shown) {
                    notify::open_settings("security/encryption");
                    break;
                }
            }
            Some(close) = closed.next() => {
                if close.args().is_ok_and(|args| args.id == shown) { break; }
            }
            else => break,
        }
    }
    Ok(())
}
