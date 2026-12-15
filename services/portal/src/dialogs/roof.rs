use gio::glib::{Variant, VariantTy};
use gio::prelude::*;

use crate::portal::{CANCELLED, ENDED, Exported, SUCCESS};

const ROOF: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Dialogs";
const INTERFACE: &str = "com.lantharos.Roof.Dialogs";
const NO_TIMEOUT: i32 = i32::MAX;

pub async fn ask(
    connection: &gio::DBusConnection,
    request: &str,
    method: &str,
    arguments: Variant,
    reply: &str,
) -> anyhow::Result<Variant> {
    let cancelling = connection.clone();
    let cancelled = request.to_owned();
    let _request = Exported::request(connection, request, move || cancel(&cancelling, &cancelled))?;
    Ok(connection
        .call_future(
            Some(ROOF),
            PATH,
            INTERFACE,
            method,
            Some(&arguments),
            Some(VariantTy::new(reply)?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?)
}

pub async fn confirm(
    connection: &gio::DBusConnection,
    request: &str,
    method: &str,
    arguments: Variant,
) -> anyhow::Result<bool> {
    let reply = ask(connection, request, method, arguments, "(b)").await?;
    Ok(reply.get::<(bool,)>().is_some_and(|(confirmed,)| confirmed))
}

pub fn update(connection: &gio::DBusConnection, method: &str, arguments: Variant) {
    connection.call(
        Some(ROOF),
        PATH,
        INTERFACE,
        method,
        Some(&arguments),
        None,
        gio::DBusCallFlags::NO_AUTO_START,
        -1,
        gio::Cancellable::NONE,
        |_| {},
    );
}

fn cancel(connection: &gio::DBusConnection, request: &str) {
    update(connection, "Cancel", (request,).to_variant());
}

pub fn response(answered: anyhow::Result<bool>, what: &str) -> u32 {
    match answered {
        Ok(true) => SUCCESS,
        Ok(false) => CANCELLED,
        Err(error) => {
            eprintln!("luft-portal: couldn't ask {what}: {error}");
            ENDED
        }
    }
}
