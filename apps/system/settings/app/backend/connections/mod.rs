pub mod bluetooth;
mod firewall;
pub mod network;
mod post;
mod profile;
mod vpn;

use adler::Builder;

pub fn connections(app: Builder) -> Builder {
    app.plugin(network::network)
        .plugin(profile::profile)
        .plugin(vpn::vpn)
        .plugin(firewall::firewall)
        .plugin(post::post)
        .plugin(bluetooth::bluetooth)
}
