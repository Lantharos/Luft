use adler::{Builder, command, commands};
use luft_network::vpn;
use luft_network::vpn::wireguard::{self, PresharedKey, WireGuard};

use super::super::outside;

/// Adds the VPN in a file the person picks, unless they pick none.
#[command]
async fn import_vpn() -> Result<bool, String> {
    vpn::import().await
}

#[command]
fn generate_wireguard_key() -> Result<String, String> {
    wireguard::generate()
}

/// The public key that belongs to a private one.
#[command]
fn wireguard_public_key(private_key: String) -> Result<String, String> {
    wireguard::public_key(&private_key)
}

#[command]
async fn add_wireguard(config: WireGuard) -> Result<(), String> {
    wireguard::add(config).await
}

#[command]
async fn set_preshared_key(key: PresharedKey) -> Result<(), String> {
    wireguard::set_preshared_key(key).await
}

pub fn vpn(app: Builder) -> Builder {
    app.commands(outside(commands![
        import_vpn,
        generate_wireguard_key,
        wireguard_public_key,
        add_wireguard,
        set_preshared_key,
    ]))
}
