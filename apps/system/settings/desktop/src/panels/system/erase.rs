use futures_util::future::join;
use luft_app::dbus::service::{Service, absent, get};
use luft_app::dbus::{error_message, error_name, failed};
use luft_app::{Commands, Empty};
use luft_i18n::t;
use luft_trust::{TRUST, group};
use sabine::SabineWindow;

use crate::L10N;

const INSTALLER: Service = Service {
    name: "com.lantharos.Installer1",
    path: "/com/lantharos/Installer1",
    interface: "com.lantharos.Installer1",
};
const INSTALLED: &str = "installed";

pub async fn erasable(Empty {}: Empty) -> Result<bool, String> {
    let (installer, trust) = join(INSTALLER.read(), TRUST.read()).await;
    let private_homes = trust?
        .and_then(|properties| get(&group(&properties, "Disk"), "PrivateHomes"))
        .unwrap_or(false);
    Ok(private_homes
        && installer?
            .and_then(|properties| get::<String>(&properties, "Phase"))
            .is_some_and(|phase| phase == INSTALLED))
}

pub async fn erase(Empty {}: Empty) -> Result<(), String> {
    if luft_policy::Policy::load().erase.allowed == Some(luft_policy::Erasing::NoOne) {
        return Err(luft_policy::MANAGED.to_owned());
    }
    if !erasable(Empty {}).await? {
        return Err(t!(L10N, "desktop-erase-unavailable"));
    }
    INSTALLER.change("Erase", &()).await.map_err(|error| {
        let refused = error_name(&error).is_some_and(|name| name.ends_with("NotAuthorized"));
        match error_message(&error) {
            _ if refused => t!(L10N, "desktop-admin-required"),
            Some(message) => message.to_owned(),
            None if absent(&error) => t!(L10N, "desktop-erase-unavailable"),
            None => failed(error),
        }
    })
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("erase_available", erasable)
        .command_async("erase_everything", erase)
}
