mod computer;
mod installing;
mod networks;
mod organization;
mod regional;
mod sign_in;

use adler::{Builder, commands, events, topics};

/// What the interface asks of this computer.
pub fn backend(app: Builder) -> Builder {
    app.commands(commands![
        installing::survey,
        installing::install,
        installing::open_moving_box,
        installing::configure,
        installing::create_account,
        installing::claim,
        installing::set_network_type,
        installing::finish_first_boot,
        installing::leave_to_owner,
        computer::enroll_signing_key,
        computer::open_disks,
        computer::restart,
        computer::shut_down,
        regional::standing,
        regional::catalog,
        regional::letters,
        regional::locate,
        regional::set_keyboard,
        regional::set_zone,
        regional::use_language,
        regional::country_without_formats,
        regional::set_formats,
        networks::open_networks,
        networks::close_networks,
        networks::set_wifi,
        networks::join_wifi,
        networks::activate_wifi,
        organization::join_with_code,
        sign_in::recovery_key,
        sign_in::print_key,
        sign_in::save_key,
        sign_in::fingerprints,
        sign_in::add_fingerprint,
        sign_in::stop_fingerprint,
        sign_in::wait_for_security_key,
        sign_in::add_security_key,
    ])
    .topics(topics![
        computer::COMPUTER,
        computer::ON_BATTERY,
        installing::INSTALLER,
        networks::NETWORKS,
        organization::STICK,
        sign_in::KEY_DRIVES,
    ])
    .events(events![networks::NETWORK_FAILED])
    .setup_async(computer::describe)
}
