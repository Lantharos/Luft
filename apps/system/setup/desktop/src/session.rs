use crate::L10N;
use gio::prelude::*;
use luft_app::dbus::{self, failed};
use luft_app::launch::{self, Token};
use luft_app::{Commands, Empty};
use luft_i18n::t;
use sabine::SabineWindow;

const LOGIN: &str = "org.freedesktop.login1";
const LOGIN_PATH: &str = "/org/freedesktop/login1";
const LOGIN_MANAGER: &str = "org.freedesktop.login1.Manager";
const DISKS: &str = "com.lantharos.disks.desktop";

async fn restart(Empty {}: Empty) -> Result<(), String> {
    dbus::system()
        .await?
        .call_method(
            Some(LOGIN),
            LOGIN_PATH,
            Some(LOGIN_MANAGER),
            "Reboot",
            &(true,),
        )
        .await
        .map(drop)
        .map_err(failed)
}

async fn shut_down(Empty {}: Empty) -> Result<(), String> {
    dbus::system()
        .await?
        .call_method(
            Some(LOGIN),
            LOGIN_PATH,
            Some(LOGIN_MANAGER),
            "PowerOff",
            &(true,),
        )
        .await
        .map(drop)
        .map_err(failed)
}

fn open_disks(Token { token }: Token) -> Result<(), String> {
    let app =
        gio_unix::DesktopAppInfo::new(DISKS).ok_or_else(|| t!(L10N, "desktop-disks-missing"))?;
    launch::start(app.upcast_ref(), &[], token.as_deref()).map_err(|error| error.to_string())
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("session_restart", restart)
        .command_async("session_shut_down", shut_down)
        .command("session_open_disks", open_disks)
}
