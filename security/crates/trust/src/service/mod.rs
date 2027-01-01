mod changes;
mod desktop;
mod drives;
mod error;
mod interface;
mod policy;
mod properties;
mod shown;
pub(crate) mod status;
mod typed;

use std::sync::Arc;
use std::time::Duration;

use luft_dbus::idle::Idle;

pub use interface::Trust;

pub const NAME: &str = "com.lantharos.Trust1";
pub const PATH: &str = "/com/lantharos/Trust1";
const IDLE_TIMEOUT: Duration = Duration::from_secs(60);

pub fn run() -> anyhow::Result<()> {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(serve())?;
    Ok(())
}

async fn serve() -> zbus::Result<()> {
    let idle = Arc::new(Idle::default());
    let connection = zbus::connection::Builder::system()
        .serve_at(PATH, Trust::new(idle.clone()))
        .serve_at(PATH, drives::Drives::new(idle.clone()))
        .name(NAME)
        .build()
        .await?;
    drives::continue_work(&connection).await?;
    let trust = connection
        .object_server()
        .interface::<_, Trust>(PATH)
        .await?;
    tokio::select! {
        () = idle.wait(IDLE_TIMEOUT) => {}
        followed = policy::follow(&trust) => {
            if let Err(error) = followed {
                eprintln!("Stopped following the policy: {error:#}");
            }
        }
    }
    connection.release_name(NAME).await?;
    Ok(())
}
