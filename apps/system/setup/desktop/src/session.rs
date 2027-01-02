use gio::prelude::*;
use luft_app::dbus::{self, failed};
use luft_app::launch;
use luft_i18n::t;

use crate::L10N;

const LOGIN: &str = "org.freedesktop.login1";
const LOGIN_PATH: &str = "/org/freedesktop/login1";
const LOGIN_MANAGER: &str = "org.freedesktop.login1.Manager";
const DISKS: &str = "com.lantharos.disks.desktop";

async fn ask(method: &str) -> Result<(), String> {
    dbus::system()
        .await?
        .call_method(
            Some(LOGIN),
            LOGIN_PATH,
            Some(LOGIN_MANAGER),
            method,
            &(true,),
        )
        .await
        .map(drop)
        .map_err(failed)
}

pub async fn restart() -> Result<(), String> {
    ask("Reboot").await
}

pub async fn shut_down() -> Result<(), String> {
    ask("PowerOff").await
}

/// Opens Disks with the activation token that brings it forward.
pub fn open_disks(token: Option<&str>) -> Result<(), String> {
    let app =
        gio_unix::DesktopAppInfo::new(DISKS).ok_or_else(|| t!(L10N, "desktop-disks-missing"))?;
    launch::start(app.upcast_ref(), &[], token).map_err(|error| error.to_string())
}
