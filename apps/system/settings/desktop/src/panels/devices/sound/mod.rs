mod card;
pub mod custom;
pub use roof::{Sound as Sample, play, preview};
mod meter;
pub use meter::Meters;
mod model;
mod pulse;
mod roof;
mod service;

use luft_app::{Commands, Empty, Events};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};

use service::Command;
use specta::Type;

#[derive(Deserialize, Serialize, Clone, Copy, Type)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Output,
    Input,
}

#[derive(Deserialize, Clone, Copy, Type)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    Output,
    Input,
    App,
}

#[derive(Deserialize, Type)]
pub struct DefaultDevice {
    direction: Direction,
    name: String,
}

#[derive(Deserialize, Type)]
pub struct Volume {
    target: Target,
    index: u32,
    volume: f64,
}

#[derive(Deserialize, Type)]
pub struct Mute {
    target: Target,
    index: u32,
    muted: bool,
}

#[derive(Deserialize, Type)]
pub struct Balance {
    index: u32,
    balance: f32,
}

#[derive(Deserialize, Type)]
pub struct PortSelection {
    direction: Direction,
    index: u32,
    port: String,
}

#[derive(Deserialize, Type)]
pub struct ProfileSelection {
    card: u32,
    profile: String,
}

#[derive(Deserialize, Type)]
pub struct MoveApp {
    index: u32,
    output: u32,
}

#[derive(Deserialize, Type)]
pub struct Meter {
    enabled: bool,
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&pulse::SOUND_CHANGED)
        .bridge_event(&meter::SOUND_LEVEL)
        .with("sound_start", events, |events, Empty {}| {
            service::send(events, Command::Publish)
        })
        .with("sound_set_default", events, |events, request| {
            service::send(events, Command::SetDefault(request))
        })
        .with("sound_set_volume", events, |events, request| {
            service::send(events, Command::SetVolume(request))
        })
        .with("sound_set_mute", events, |events, request| {
            service::send(events, Command::SetMute(request))
        })
        .with("sound_set_balance", events, |events, request| {
            service::send(events, Command::SetBalance(request))
        })
        .with("sound_set_port", events, |events, request| {
            service::send(events, Command::SetPort(request))
        })
        .with("sound_set_profile", events, |events, request| {
            service::send(events, Command::SetProfile(request))
        })
        .with("sound_move_app", events, |events, request| {
            service::send(events, Command::MoveApp(request))
        })
        .with("sound_meter", events, |events, request| {
            service::send(events, Command::Meter(request))
        })
        .command_async("sound_preview", roof::preview)
        .command_async("sound_play", roof::play)
        .command_async("sound_custom_choose", custom::choose)
        .command_async("sound_custom_use_set", custom::use_set)
        .command("sound_custom_reset", custom::reset)
        .command("sound_custom_reset_all", custom::reset_all)
}
