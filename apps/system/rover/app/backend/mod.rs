mod apps;
mod chooser;
mod cloud;
mod drives;
mod files;
mod folder;
mod latest;
mod launch;
mod locations;
mod preview;
mod printing;
mod search;
mod vaults;

use adler::{App, Builder, commands, events, topics};

pub use chooser::chooser;
use drives::{Window, devices, windows};
use files::{archive, inspect, jobs, measure};
use folder::{Beside, Folders};
use launch::{OPENED, OPENED_FOR, Opening};
use locations::settings::{self, Settings};
use locations::{recents, servers, sidebar};

/// Whether this is a window for looking at the interface, which changes nothing for good.
fn preview() -> bool {
    std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory")
}

/// Everything in Rover's own window.
pub fn rover(app: Builder) -> Builder {
    app.plugin(preview::preview)
        .plugin(places)
        .plugin(work)
        .plugin(connections)
        .topics(topics![OPENED_FOR])
        .events(events![OPENED])
        .setup(|app| {
            start(&app);
            Ok(())
        })
        .on_launch(|app, launch| {
            if let Some(opening) = Opening::of(launch) {
                app.emit(&OPENED, opening);
            }
        })
}

/// Folders, and the ways to get to them.
fn places(app: Builder) -> Builder {
    app.commands(commands![
        folder::visit,
        folder::follow_beside,
        folder::refresh,
        folder::settle,
        locations::folders_in,
        locations::paths,
        settings::keep_layout,
        settings::keep_folder_view,
        sidebar::edit_sidebar,
        sidebar::toggle_pin,
        sidebar::set_look,
        sidebar::about,
        sidebar::trashed,
        recents::follow_recents,
        search::search,
        search::stop_search,
    ])
    .topics(topics![
        folder::FOLDER,
        folder::SURVEY,
        locations::PLACES,
        settings::LAYOUT,
        settings::FOLDER_VIEWS,
        sidebar::SIDEBAR,
        recents::RECENTS,
    ])
    .events(events![folder::LISTED, folder::CHANGED, folder::TOUCHED])
}

/// What can be done with files.
fn work(app: Builder) -> Builder {
    app.commands(commands![
        jobs::operate,
        jobs::cancel_job,
        jobs::pause_job,
        jobs::resolve_conflict,
        archive::offer_apps,
        inspect::inspect,
        inspect::allow_program,
        measure::measure,
        measure::stop_measuring,
        apps::apps_for,
        apps::file_apps,
        apps::set_default_app,
        apps::open_file,
        apps::open_terminal,
        apps::convert,
        apps::print,
        apps::extension_opened,
        apps::run_extension,
        vaults::ways,
        vaults::encrypt,
        vaults::decrypt,
        vaults::open_locked,
        vaults::lock,
        vaults::enroll_key,
        vaults::change_lock,
        vaults::share_encrypted,
        vaults::own_key,
        vaults::lock_after,
        vaults::set_lock_after,
        vaults::save_recovery_key,
        vaults::print_recovery_key,
        vaults::watch_for_key,
        vaults::forget_key,
        vaults::cancel_key,
    ])
    .topics(topics![
        jobs::HISTORY,
        apps::CONVERTIBLE,
        apps::EXTENSIONS,
        vaults::OPEN_VAULTS,
        vaults::SECURITY_KEY,
    ])
}

/// Drives, servers and the cloud.
fn connections(app: Builder) -> Builder {
    app.commands(commands![
        drives::detach,
        drives::manage_drive,
        drives::usage,
        drives::explore_space,
        windows::open_windows,
        servers::connect,
        servers::resolve,
        servers::stop_connecting,
        servers::answer_server,
        servers::nearby_servers,
        servers::keep_server,
        servers::forget_server,
        cloud::look_in_cloud,
        cloud::keep_on_device,
        cloud::free_up,
        cloud::share_link,
        cloud::web_address,
        cloud::rename_document,
        cloud::trash_documents,
        cloud::export_document,
        cloud::dismiss_conflict,
        cloud::sign_in_to_google,
        cloud::stop_signing_in,
    ])
    .topics(topics![
        drives::DISKS_INSTALLED,
        devices::DEVICES,
        devices::SYSTEM_SPACE,
        windows::WINDOWS,
        servers::SERVERS,
        cloud::CLOUD_DRIVES,
        cloud::QUOTAS,
        cloud::CLOUD_FOLDER,
    ])
    .events(events![
        servers::SERVER_ASKS,
        cloud::CLOUD_CHANGED,
        cloud::SIGN_IN_STEP,
    ])
}

fn start(app: &App) {
    let opening = Opening::of(&app.launch());
    let first = launch::first_folder(app, opening.as_ref());
    app.send(&OPENED_FOR, &opening);

    let settings = Settings::open();
    let kept = settings.read();
    settings::announce(app, &kept);
    sidebar::announce(app, &kept);
    servers::announce(app, &kept);
    app.send(&locations::PLACES, locations::places().as_slice());
    app.manage(settings);
    app.manage(servers::Connecting::default());

    let folders = app.manage(Folders::new(
        first.clone(),
        Beside {
            follows: |_| true,
            keeps: |_| true,
        },
    ));
    folders.visit(app, first);
    app.manage(recents::Recents::default());
    app.manage(search::Searches::default());

    app.manage(jobs::Jobs::default()).announce(app);
    app.manage(measure::Measuring::default());
    app.manage(vaults::KeyWatch::default());
    app.manage(cloud::Cloud::default());
    apps::watch(app);

    app.send(&drives::DISKS_INSTALLED, &rover_lib::can_manage_drives());
    if preview() {
        drives::watch(app, Window::Preview);
        adler::spawn(cloud::watch_quotas(app.clone()));
    } else {
        drives::watch(app, Window::Browser);
        adler::spawn(cloud::watch(app.clone()));
    }
}
