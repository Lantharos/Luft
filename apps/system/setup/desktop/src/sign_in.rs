use futures_util::StreamExt;
use luft_app::dbus::{self, failed};
pub use luft_fingerprint::{EnrollProgress, Fingerprints, list as fingerprints};
pub use luft_security_keys::{FoundSecurityKey, SignInChange, wait_for_key};
use tokio::sync::Notify;
use zbus::message::Type;
use zbus::{MatchRule, MessageStream};

use crate::installer::{self, INSTALLER};

const STATUS: &str = "FingerprintStatus";

static STOPPED: Notify = Notify::const_new();

/// Adds a fingerprint for the account being set up, and says how each touch went until the
/// reader is done or `stop_fingerprint` is called.
pub async fn add_fingerprint(
    finger: &str,
    progress: impl Fn(EnrollProgress),
) -> Result<(), String> {
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .sender(INSTALLER.name)
        .interface(INSTALLER.interface)
        .member(STATUS)
        .build()
        .map_err(failed)?;
    let mut touches = MessageStream::for_match_rule(rule, dbus::system().await?, None)
        .await
        .map_err(failed)?;
    installer::call::<_, ()>("EnrollFingerprint", &(finger,)).await?;
    loop {
        tokio::select! {
            () = STOPPED.notified() => return Ok(()),
            touch = touches.next() => {
                let Some(touch) = touch else { return Ok(()) };
                let (result, done) = touch
                    .and_then(|touch| touch.body().deserialize::<(String, bool)>())
                    .map_err(failed)?;
                progress(EnrollProgress { result, done });
                if done {
                    return Ok(());
                }
            }
        }
    }
}

pub async fn stop_fingerprint() -> Result<(), String> {
    STOPPED.notify_waiters();
    installer::call("StopFingerprint", &()).await
}

async fn enroll_security_key(pin: String) -> zbus::Result<String> {
    INSTALLER.change("EnrollSecurityKey", &(pin,)).await
}

/// Adds the security key that's plugged in, and says each time it wants to be touched.
pub async fn add_security_key(pin: String, touch: impl Fn(u32)) -> Result<SignInChange, String> {
    luft_security_keys::enroll(pin, enroll_security_key, touch).await
}
