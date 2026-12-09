use luft_identity::caller;
use zbus::Connection;
use zbus::message::Header;

use super::error::Error;
use crate::boot::desktop;

const KESTREL_UNIT: &str = "kestrel.service";
const WRAPPER: &str = "/usr/libexec/kestrel-wrapper";

async fn from_kestrel(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
    let in_unit = caller::session_unit(connection, header)
        .await
        .is_some_and(|unit| unit.name == KESTREL_UNIT);
    if in_unit
        && caller::luft_program(connection, header, &[WRAPPER])
            .await
            .is_some()
    {
        return Ok(());
    }
    Err(Error::not_authorized())
}

async fn note(
    connection: &Connection,
    header: &Header<'_>,
    work: fn() -> anyhow::Result<()>,
) -> Result<(), Error> {
    from_kestrel(connection, header).await?;
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|_| Error::Failed("The desktop's state couldn't be noted.".to_owned()))??;
    Ok(())
}

pub async fn held(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
    note(connection, header, desktop::held).await
}

pub async fn failed(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
    note(connection, header, desktop::failed).await
}
