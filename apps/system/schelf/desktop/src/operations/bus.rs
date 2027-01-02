use luft_app::dbus::{self, failed};
use luft_app::identity::caller;
use luft_dbus_macros::introspect;
use luft_software::progress::Progress;
use schelf_core::operations::bus::{NAME, PATH, UNKNOWN_FRACTION};
use schelf_core::operations::{OperationState, Request};
use zbus::fdo::{self, RequestNameFlags};
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use super::{Notice, Queue};

struct Operations {
    queue: Queue,
}

#[introspect]
#[interface(name = "com.lantharos.Schelf1")]
impl Operations {
    async fn start(
        &self,
        request: &str,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<u64> {
        caller::refuse_sandboxed(connection, &header).await?;
        let request: Request = serde_json::from_str(request)
            .map_err(|error| fdo::Error::InvalidArgs(error.to_string()))?;
        Ok(self.queue.submit(request))
    }

    async fn cancel(
        &self,
        id: u64,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<()> {
        caller::refuse_sandboxed(connection, &header).await?;
        self.queue.stop(id);
        Ok(())
    }

    #[zbus(signal)]
    async fn changed(
        emitter: &SignalEmitter<'_>,
        id: u64,
        state: &str,
        stage: &str,
        fraction: f64,
    ) -> zbus::Result<()>;

    #[zbus(signal)]
    async fn finished(
        emitter: &SignalEmitter<'_>,
        id: u64,
        outcome: &str,
        error: &str,
    ) -> zbus::Result<()>;
}

async fn changed(
    emitter: &SignalEmitter<'_>,
    id: u64,
    state: OperationState,
    progress: Option<Progress>,
) -> zbus::Result<()> {
    let stage = progress.map_or("", |progress| progress.stage.name());
    let fraction = progress
        .and_then(|progress| progress.fraction)
        .map_or(UNKNOWN_FRACTION, f64::from);
    Operations::changed(emitter, id, state.name(), stage, fraction).await
}

pub async fn serve(queue: Queue) -> Result<(), String> {
    let mut notices = queue.listen();
    let connection = dbus::session().await?;
    connection
        .object_server()
        .at(
            PATH,
            Operations {
                queue: queue.clone(),
            },
        )
        .await
        .map_err(failed)?;
    connection
        .request_name_with_flags(NAME, RequestNameFlags::DO_NOT_QUEUE)
        .await
        .map_err(failed)?;
    let emitter = SignalEmitter::new(connection, PATH).map_err(failed)?;
    while let Some(notice) = notices.recv().await {
        let sent = match notice {
            Notice::Listed(_) => continue,
            Notice::Changed {
                id,
                state,
                progress,
            } => changed(&emitter, id, state, progress).await,
            Notice::Finished { id, outcome, error } => {
                let error = error.as_deref().unwrap_or_default();
                Operations::finished(&emitter, id, outcome.name(), error).await
            }
        };
        sent.map_err(failed)?;
    }
    Ok(())
}
