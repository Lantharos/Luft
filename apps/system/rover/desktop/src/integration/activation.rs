use std::{env, process};

use luft_app::launch::TOKEN_VARIABLES;
use luft_dbus_macros::introspect;
use zbus::{Connection, proxy};

#[introspect]
#[proxy(
    interface = "com.lantharos.Roof.Activation",
    default_service = "com.lantharos.Roof",
    default_path = "/com/lantharos/Roof/Activation"
)]
trait Activation {
    fn token(&self, pid: u32) -> zbus::Result<String>;
}

pub async fn token_for(connection: &Connection, pid: u32) -> Option<String> {
    let token = ActivationProxy::new(connection)
        .await
        .ok()?
        .token(pid)
        .await
        .ok()?;
    (!token.is_empty()).then_some(token)
}

/// Asks the desktop for the token of whatever started this process, when it didn't pass one on.
/// It goes into the environment, so this comes before any thread starts.
pub fn claim_before_threads() {
    if TOKEN_VARIABLES
        .iter()
        .any(|variable| env::var_os(variable).is_some())
    {
        return;
    }
    let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    else {
        return;
    };
    let token = runtime
        .block_on(async { token_for(&Connection::session().await.ok()?, process::id()).await });
    drop(runtime);
    if let Some(token) = token {
        unsafe { env::set_var(TOKEN_VARIABLES[0], token) };
    }
}
