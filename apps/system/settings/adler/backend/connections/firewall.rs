use adler::{Builder, Type, command, commands};
use luft_network::firewall::{self, ChangeAppAccess, Classify, Firewall, ForgetApp, OpenPort};
use schelf_lib::extensions::{self, Extension};
use serde::Serialize;

use super::super::outside;

/// What the firewall lets in, and the extensions that may have asked it to.
#[derive(Serialize, Type)]
struct FirewallDetails {
    rules: Option<Firewall>,
    extensions: Option<Vec<Extension>>,
}

#[command]
async fn read_firewall() -> Result<Option<Firewall>, String> {
    firewall::read().await
}

#[command]
async fn read_firewall_details() -> Result<FirewallDetails, String> {
    let (rules, extensions) = tokio::join!(firewall::read(), extensions::list());
    Ok(FirewallDetails {
        rules: rules?,
        extensions: extensions.ok(),
    })
}

/// Says whether a network is the person’s own or one of strangers.
#[command]
async fn classify_network(network: Classify) -> Result<(), String> {
    firewall::classify(network).await
}

#[command]
async fn open_port(port: OpenPort) -> Result<(), String> {
    firewall::open_port(port).await
}

#[command]
async fn close_port(port: OpenPort) -> Result<(), String> {
    firewall::close_port(port).await
}

#[command]
async fn set_firewall_access(change: ChangeAppAccess) -> Result<(), String> {
    firewall::set_app_access(change).await
}

/// Has the firewall ask about an app again.
#[command]
async fn forget_firewall_app(app: ForgetApp) -> Result<(), String> {
    firewall::forget_app(app).await
}

pub fn firewall(app: Builder) -> Builder {
    app.commands(outside(commands![
        read_firewall,
        read_firewall_details,
        classify_network,
        open_port,
        close_port,
        set_firewall_access,
        forget_firewall_app,
    ]))
}
