mod access;
mod background;
mod capture;
mod desk;
mod dialogs;
mod inhibit;
mod lockdown;
mod notifications;
mod portal;
mod remote;
mod schemas;
mod settings;
mod shortcuts;

use std::rc::Rc;

use gio::glib;
use gio::prelude::*;

use access::AccessPortal;
use capture::grants::Grants;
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
    luft_dbus::panics::report();
    let connection = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?;
    let _owner = portal::watch_owner(&connection);
    capture::prune_screenshots();
    let portal = SettingsPortal::new(connection.clone());
    let _registration = portal.register()?;
    if kiosk_session()? {
        return serve(&connection);
    }
    let access = AccessPortal::new(connection.clone());
    let _access = access.register()?;
    let sessions = capture::session::Sessions::default();
    let grants = Rc::new(Grants::new(connection.clone()));
    let screen_cast = ScreenCastPortal::new(connection.clone(), grants.clone(), sessions.clone());
    let _screen_cast = screen_cast.register()?;
    let clipboard = ClipboardPortal::new(connection.clone(), sessions.clone());
    let _clipboard = clipboard.register()?;
    let _revoked = capture::session::follow_revoked(&connection, &grants, &sessions);
    let remote_desktop = RemoteDesktopPortal::new(connection.clone(), grants, sessions);
    let _remote_desktop = remote_desktop.register()?;
    let screenshot = ScreenshotPortal::new(connection.clone());
    let _screenshot = screenshot.register()?;
    let global_shortcuts = GlobalShortcutsPortal::new(connection.clone())?;
    let _global_shortcuts = global_shortcuts.register()?;
    let inhibit = InhibitPortal::new(connection.clone());
    let _inhibit = inhibit.register()?;
    let _notifications = notifications::register(&connection)?;
    let _lockdown = lockdown::register(&connection)?;
    let _background = background::register(&connection)?;
    let _sign_in = background::follow_sign_in()?;
    dialogs::register_all(&connection)?;
    serve(&connection)
}

fn kiosk_session() -> anyhow::Result<bool> {
    let contents = match std::fs::read("/run/luft/policy/policy.json") {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error.into()),
    };
    let policy: serde_json::Value = serde_json::from_slice(&contents)?;
    let kiosk = &policy["kiosk"];
    Ok(
        kiosk["account"] == glib::user_name().to_string_lossy().as_ref()
            && (kiosk["app"].is_string() || kiosk["site"].is_string()),
    )
}

fn serve(connection: &gio::DBusConnection) -> anyhow::Result<()> {
    own_name(connection)?;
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
