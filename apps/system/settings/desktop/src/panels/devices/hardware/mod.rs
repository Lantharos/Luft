mod keyboards;
pub use keyboards::copilot_key;
mod pointers;
mod watch;
pub use watch::observe;

use serde::Serialize;

use crate::panels::connections::bluetooth;

use super::{pen, power};

#[derive(Serialize, Clone, Copy, PartialEq, Eq, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Hardware {
    bluetooth: bool,
    battery: bool,
    mouse: bool,
    touchpad: bool,
    copilot_key: bool,
    wifi: bool,
    pen: bool,
}

async fn detect() -> Hardware {
    let pointers = pointers::detect();
    Hardware {
        bluetooth: bluetooth::present().await,
        battery: power::has_battery().await,
        mouse: pointers.mouse,
        touchpad: pointers.touchpad,
        copilot_key: keyboards::copilot_key(),
        wifi: luft_network::has_wifi().await,
        pen: pen::present().await,
    }
}
