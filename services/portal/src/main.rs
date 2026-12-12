mod schemas;
mod settings;

use gio::glib;
use gio::prelude::*;

use settings::SettingsPortal;

const BUS_NAME: &str = "org.freedesktop.impl.portal.desktop.luft";
const DO_NOT_QUEUE: u32 = 4;
const PRIMARY_OWNER: u32 = 1;

fn main() -> anyhow::Result<()> {
    let connection = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?;
    let portal = SettingsPortal::new(connection.clone());
    let _registration = portal.register()?;
    own_name(&connection)?;
    glib::MainLoop::new(None, false).run();
    Ok(())
}

fn own_name(connection: &gio::DBusConnection) -> anyhow::Result<()> {
    let reply = connection.call_sync(
        Some("org.freedesktop.DBus"),
        "/org/freedesktop/DBus",
        "org.freedesktop.DBus",
        "RequestName",
        Some(&(BUS_NAME, DO_NOT_QUEUE).to_variant()),
        Some(glib::VariantTy::new("(u)")?),
        gio::DBusCallFlags::NONE,
        -1,
        gio::Cancellable::NONE,
    )?;
    match reply.get::<(u32,)>() {
        Some((PRIMARY_OWNER,)) => Ok(()),
        _ => anyhow::bail!("{BUS_NAME} already has an owner"),
    }
}
