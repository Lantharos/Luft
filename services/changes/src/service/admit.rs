use luft_identity::caller;
use zbus::Connection;
use zbus::message::Header;

use super::error::Error;

const SESSION_UNIT: &str = "kestrel.service";
const GUARD: &str = "/usr/libexec/roof/guard";

/// Lets only the desktop of the person at the screen hand over changes: the
/// one place that shows them for review before they reach this service.
pub async fn guard(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
    let in_unit = caller::session_unit(connection, header)
        .await
        .is_some_and(|unit| unit.name == SESSION_UNIT);
    if in_unit
        && caller::luft_program(connection, header, &[GUARD])
            .await
            .is_some()
    {
        return Ok(());
    }
    eprintln!("Refused changes from a caller that isn't {GUARD} in {SESSION_UNIT}");
    Err(Error::not_authorized())
}
