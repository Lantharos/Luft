use std::future::Future;

use adler::{App, Topic, Type, command};
use serde::Serialize;
use setup_lib::installer::Phase;
use setup_lib::network::firewall::NewNetwork;
use setup_lib::trust::{self, TrustState};
use setup_lib::{
    EncryptionPolicy, encryption, hardware, installer, joining, meet_intent, network, session,
};

use super::{installing, organization, sign_in};

/// This computer, as it is when Setup starts.
pub static COMPUTER: Topic<Computer> = Topic::new("computer").from_setup();
/// Whether the computer runs on its battery.
pub static ON_BATTERY: Topic<bool> = Topic::new("on-battery");

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Computer {
    phase: Phase,
    nvidia: bool,
    portable: bool,
    /// Whether it has a fingerprint reader.
    fingerprint: bool,
    /// Whether a security key is plugged in.
    security_key: bool,
    /// Whether Meet Luft started this from Windows, rather than a USB stick.
    from_windows: bool,
    on_cable: bool,
    encryption: EncryptionPolicy,
    trust: Option<TrustState>,
    /// The networks it’s on that nobody said the type of yet.
    new_networks: Vec<NewNetwork>,
    /// The organization it belongs to already.
    organization: Option<String>,
}

/// Runs for as long as the app does, and says when it had to stop.
fn follow(what: &'static str, work: impl Future<Output = Result<(), String>> + 'static) {
    adler::spawn(async move {
        if let Err(error) = work.await {
            eprintln!("Can't follow {what}: {error}");
        }
    });
}

pub async fn describe(app: App) -> adler::Result {
    let (state, hardware, trust, firewall, networks, member) = tokio::join!(
        installer::state(),
        hardware::detect(),
        trust::state(),
        network::firewall::read(),
        network::network(),
        joining::current(),
    );
    let phase = state?.map(|state| state.phase).unwrap_or_default();
    let installing = !matches!(phase, Phase::FirstBoot | Phase::Handover);
    app.send(
        &COMPUTER,
        &Computer {
            nvidia: hardware.nvidia,
            portable: hardware.portable,
            fingerprint: hardware.fingerprint,
            security_key: hardware.security_key,
            from_windows: meet_intent().is_some(),
            on_cable: networks.is_ok_and(|network| network.on_cable()),
            encryption: encryption(),
            trust: trust?,
            new_networks: firewall?.map_or_else(Vec::new, |firewall| firewall.unclassified),
            organization: member?.name,
            phase,
        },
    );
    if installing {
        let (battery, state, drives) = (app.clone(), app.clone(), app.clone());
        follow(
            "the battery",
            hardware::watch_battery(move |on| battery.send(&ON_BATTERY, &on)),
        );
        follow(
            "installing",
            installer::watch(move |now| state.send(&installing::INSTALLER, &now)),
        );
        follow(
            "USB drives",
            setup_lib::key_drives::watch(move |now| {
                drives.send(&sign_in::KEY_DRIVES, now.as_slice());
            }),
        );
        follow("organizations' files", organization::watch_sticks(app));
    }
    Ok(())
}

/// Readies Luft’s key for Secure Boot, and gives the code the next start asks for.
#[command]
pub async fn enroll_signing_key() -> Result<String, String> {
    trust::enroll().await
}

#[command]
pub async fn open_disks(app: App) -> Result<(), String> {
    let token = app.activation_token().await;
    session::open_disks(token.as_deref())
}

#[command]
pub async fn restart() -> Result<(), String> {
    session::restart().await
}

#[command]
pub async fn shut_down() -> Result<(), String> {
    session::shut_down().await
}
