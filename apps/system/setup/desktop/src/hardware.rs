use luft_app::dbus::service::{Service, get};
use serde::Serialize;
use specta::Type;

const CHASSIS: &str = "/sys/class/dmi/id/chassis_type";
const PORTABLE_CHASSIS: [u32; 8] = [8, 9, 10, 11, 14, 30, 31, 32];
const UPOWER: Service = Service {
    name: "org.freedesktop.UPower",
    path: "/org/freedesktop/UPower",
    interface: "org.freedesktop.UPower",
};

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Hardware {
    pub nvidia: bool,
    pub portable: bool,
    pub on_battery: bool,
    pub fingerprint: bool,
    pub security_key: bool,
}

fn portable() -> bool {
    std::fs::read_to_string(CHASSIS)
        .unwrap_or_default()
        .trim()
        .parse::<u32>()
        .is_ok_and(|chassis| PORTABLE_CHASSIS.contains(&chassis))
}

pub async fn detect() -> Hardware {
    Hardware {
        nvidia: !luft_variant::nvidia_cards().is_empty(),
        portable: portable(),
        on_battery: UPOWER
            .read()
            .await
            .ok()
            .flatten()
            .and_then(|properties| get(&properties, "OnBattery"))
            .unwrap_or(false),
        fingerprint: luft_fingerprint::reader_present().await,
        security_key: luft_security_keys::plugged_in().await,
    }
}
