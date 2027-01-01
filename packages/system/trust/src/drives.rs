use std::io::{PipeReader, Write};

use zbus::proxy::MethodFlags;
use zbus::{Connection, Fd};

use crate::{DRIVES, Outcome, declined, explain, unlocking};

/// Leave to change drives through UDisks without giving a password each time, for as long as this
/// is kept.
pub struct Leave {
    _connection: Connection,
}

/// Asks for leave to change drives, which is `None` when whoever was asked declined.
pub async fn ask_to_change() -> Result<Option<Leave>, String> {
    let connection = Connection::system().await.map_err(luft_dbus::failed)?;
    let asked = zbus::Proxy::new(&connection, DRIVES.name, DRIVES.path, DRIVES.interface)
        .await
        .map_err(luft_dbus::failed)?
        .call_with_flags::<_, _, ()>("AllowChanges", MethodFlags::ALLOW_INTERACTIVE_AUTH, &())
        .await;
    match asked {
        Ok(_) => Ok(Some(Leave {
            _connection: connection,
        })),
        Err(error) if declined(&error) => Ok(None),
        Err(error) => Err(explain(&error)),
    }
}

fn piped(secret: &str) -> Result<PipeReader, String> {
    let (reader, mut writer) = std::io::pipe().map_err(|error| error.to_string())?;
    writer
        .write_all(secret.as_bytes())
        .map_err(|error| error.to_string())?;
    Ok(reader)
}

/// Opens an encrypted drive and returns the opened device. The passphrase
/// goes to trustd through a pipe, so it is never part of a message on the bus.
pub async fn unlock(device: &str, passphrase: &str) -> Result<Outcome<String>, String> {
    let passphrase = piped(passphrase)?;
    unlocking(
        &DRIVES,
        "UnlockWithPassphrase",
        &(device, Fd::from(&passphrase)),
    )
    .await
}

/// Makes what an unlocked drive holds `size` bytes, or as big as its partition for none. The key
/// this computer keeps is used when `passphrase` is empty.
pub async fn resize(device: &str, size: u64, passphrase: &str) -> Result<Outcome<()>, String> {
    let passphrase = piped(passphrase)?;
    unlocking(&DRIVES, "Resize", &(device, size, Fd::from(&passphrase))).await
}

pub async fn change_passphrase(
    device: &str,
    current: &str,
    new: &str,
) -> Result<Outcome<()>, String> {
    let (current, new) = (piped(current)?, piped(new)?);
    unlocking(
        &DRIVES,
        "ChangePassphrase",
        &(device, Fd::from(&current), Fd::from(&new)),
    )
    .await
}
