use std::pin::pin;

use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::stream;
use luft_dbus::objects;
use settings_lib::bluetooth::{self, Bluetooth, actions, adapter, agent, rfkill, signals, windows};

use super::super::{following, outside};

/// The Bluetooth devices around, unless Bluetooth can’t be used.
static BLUETOOTH: Topic<Option<Bluetooth>> = Topic::new("bluetooth");
/// What a device being paired waits for.
static PAIRING: Topic<Option<agent::PairingRequest>> = Topic::new("pairing");
/// Devices that Windows on this computer is paired with, and Luft isn’t yet.
static WINDOWS_DEVICES: Topic<[windows::WindowsDevice]> = Topic::new("windows-devices");

#[derive(Clone)]
struct Prompt(App);

impl agent::Prompt for Prompt {
    fn request(&self, request: agent::PairingRequest) {
        self.0.send(&PAIRING, &Some(request));
    }

    fn cancel(&self) {
        self.0.send(&PAIRING, &None);
    }
}

/// Follows the devices. Browsing also looks for new ones and answers them, until [`leave`].
pub async fn follow(app: &App, browse: bool) {
    following(app, &BLUETOOTH, async {
        let mut changes = pin!(stream::select(signals::bluez().await?, rfkill::changes()));
        if browse {
            if let Err(error) = agent::register(&Prompt(app.clone())).await {
                eprintln!("Devices can’t be paired: {error}");
            }
            app.send(
                &WINDOWS_DEVICES,
                &windows::waiting().await.unwrap_or_default(),
            );
        } else {
            while !bluetooth::present().await {
                app.send(&BLUETOOTH, &None);
                if !objects::settle(&mut changes).await {
                    return Ok(());
                }
            }
        }
        loop {
            let found = bluetooth::bluetooth().await?;
            if browse && let Some(adapter) = &found.adapter {
                actions::browse(adapter).await;
            }
            app.send(&BLUETOOTH, &Some(found));
            if !objects::settle(&mut changes).await {
                return Ok(());
            }
        }
    })
    .await;
}

pub async fn leave(app: &App) {
    agent::unregister(&Prompt(app.clone())).await;
    if let Ok(adapter) = adapter().await {
        actions::stop_browsing(&adapter).await;
    }
}

#[command]
async fn set_bluetooth(enabled: bool) -> Result<(), String> {
    actions::set_powered(&adapter().await?, enabled).await
}

/// Lets other devices find this computer, for some seconds or without end when that’s 0.
#[command]
async fn set_bluetooth_visible(visible: bool, seconds: u32) -> Result<(), String> {
    actions::set_visible(&adapter().await?, visible, seconds).await
}

#[command]
async fn connect_bluetooth_device(device: String) -> Result<(), String> {
    actions::connect(&device).await
}

#[command]
async fn disconnect_bluetooth_device(device: String) -> Result<(), String> {
    actions::disconnect(&device).await
}

#[command]
async fn pair_device(device: String) -> Result<(), String> {
    actions::pair(&device).await
}

#[command]
async fn cancel_pairing(device: String) -> Result<(), String> {
    actions::cancel_pairing(&device).await
}

/// Answers what a device waits for, or refuses it without a value.
#[command]
fn answer_pairing(id: u32, value: Option<String>) {
    agent::answer(id, value);
}

#[command]
async fn forget_device(device: String) -> Result<(), String> {
    actions::forget(&device).await
}

/// Lets a device connect on its own.
#[command]
async fn trust_device(device: String, trusted: bool) -> Result<(), String> {
    actions::set_trusted(&device, trusted).await
}

/// Takes over the devices that are paired with Windows, and says how many those were.
#[command]
async fn import_windows_devices() -> Result<u32, String> {
    windows::import().await
}

pub fn bluetooth(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_bluetooth,
        set_bluetooth_visible,
        connect_bluetooth_device,
        disconnect_bluetooth_device,
        pair_device,
        cancel_pairing,
        answer_pairing,
        forget_device,
        trust_device,
        import_windows_devices,
    ]))
    .topics(topics![BLUETOOTH, PAIRING, WINDOWS_DEVICES])
}
