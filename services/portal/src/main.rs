mod access;
mod capture;
mod desk;
mod dialogs;
mod inhibit;
mod portal;
mod remote;
mod schemas;
mod settings;
mod shortcuts;

use gio::glib;
use gio::prelude::*;

use access::AccessPortal;
use capture::{ScreenCastPortal, ScreenshotPortal};
use inhibit::InhibitPortal;
use remote::{ClipboardPortal, RemoteDesktopPortal};
use settings::SettingsPortal;
use shortcuts::GlobalShortcutsPortal;

static L10N: luft_i18n::Localizer = luft_i18n::localizer!("locales", ["portal"]);

const BUS_NAME: &str = "org.freedesktop.impl.portal.desktop.luft";
const DO_NOT_QUEUE: u32 = 4;
const PRIMARY_OWNER: u32 = 1;

fn main() -> anyhow::Result<()> {
    let connection = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?;
    let portal = SettingsPortal::new(connection.clone());
    let _registration = portal.register()?;
    let access = AccessPortal::new(connection.clone());
    let _access = access.register()?;
    let sessions = capture::session::Sessions::default();
    let screen_cast = ScreenCastPortal::new(connection.clone(), sessions.clone());
    let _screen_cast = screen_cast.register()?;
    let clipboard = ClipboardPortal::new(connection.clone(), sessions.clone());
    let _clipboard = clipboard.register()?;
    let _revoked = capture::session::follow_revoked(&connection, &sessions);
    let remote_desktop = RemoteDesktopPortal::new(connection.clone(), sessions);
    let _remote_desktop = remote_desktop.register()?;
    let screenshot = ScreenshotPortal::new(connection.clone());
    let _screenshot = screenshot.register()?;
    let global_shortcuts = GlobalShortcutsPortal::new(connection.clone())?;
    let _global_shortcuts = global_shortcuts.register()?;
    let inhibit = InhibitPortal::new(connection.clone());
    let _inhibit = inhibit.register()?;
    dialogs::register_all(&connection)?;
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
