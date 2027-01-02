mod account;
mod catalog;
mod developer;
mod extensions;
mod library;
mod media;
mod options;
mod policy;
mod preview;
mod queue;
mod windows;

use adler::{App, Builder, commands, events, topics};
use gio::glib::MainContext;
use luft_dbus::runtime;

pub use media::decoding;
pub use windows::run;

use options::places::Drives;
use windows::Installing;

/// Runs work on the runtime that keeps this process's bus connections, which outlasts any window.
async fn lasting<T: Send + 'static>(
    work: impl Future<Output = Result<T, String>> + Send + 'static,
) -> Result<T, String> {
    runtime::spawn(work)
        .await
        .map_err(|error| error.to_string())?
}

/// What runs in each of Schelf's windows, the one for a file among them.
fn backend(app: Builder, file: Option<Installing>) -> Builder {
    app.commands(commands![
        queue::run,
        queue::start_updates,
        queue::follow_operation,
        queue::stop_operation,
        queue::check_updates,
        catalog::discover,
        catalog::browse,
        catalog::refresh_catalog,
        catalog::product,
        catalog::follow_channel,
        library::refresh_inventory,
        library::open_app,
        library::restart_app,
        library::file::read_file,
        library::file::offered_elsewhere,
        library::file::run_program,
        library::sources::list_sources,
        library::sources::check_source,
        library::sources::trust_source,
        options::launcher::launcher_options,
        options::launcher::rename_launcher,
        options::launcher::set_launcher_icon,
        options::launcher::reset_launcher_icons,
        options::places::places,
        options::places::give_drive,
        options::places::take_drive,
        options::places::add_folder,
        options::places::remove_folder,
        options::places::watch_drives,
        options::services::set_service,
        options::alerts::alerts,
        options::alerts::set_alerts,
        options::desktop::desktop_options,
        options::desktop::set_desktop_option,
        options::sandbox::sandbox,
        options::sandbox::set_sandbox,
        account::refresh_account,
        account::dismiss_notices,
        account::sign_in,
        account::cancel_sign_in,
        account::sign_out,
        extensions::watch_extensions,
        extensions::extension_page,
        extensions::arrange_taskbar,
        extensions::change_extension,
        extensions::set_extension,
        extensions::act_on_extension,
        extensions::copy_extension,
        extensions::run_extension_from_folder,
        extensions::stop_unreviewed,
        media::picture,
        media::tint,
        media::play_clip,
        developer::publishers,
        developer::projects,
        developer::members,
        developer::tools,
        developer::verification,
        developer::namespaces,
        developer::publisher_domain,
        developer::project,
        developer::stats,
        developer::releases,
        developer::release,
        developer::people,
        developer::changes::check_publisher_domain,
        developer::changes::check_project_domain,
        developer::changes::take_back_invite,
        developer::changes::uninvite,
        developer::changes::revoke_token,
        developer::changes::promote,
        developer::changes::change_rollout,
        developer::changes::ask_approval,
        developer::changes::approval,
        developer::changes::cancel_approval,
    ])
    .topics(topics![
        preview::PREVIEW,
        windows::FILE,
        policy::POLICY,
        queue::OPERATIONS,
        library::INVENTORY,
        library::UNAVAILABLE,
        account::PROFILE,
        extensions::EXTENSIONS,
        extensions::ARRANGEMENT,
        media::CLIP,
    ])
    .events(events![
        queue::FINISHED,
        options::places::DRIVES_CHANGED,
        extensions::PAGE_CHANGED,
    ])
    .executor(|app| MainContext::new().block_on(app))
    .setup(|app| {
        start(&app, file);
        Ok(())
    })
}

fn start(app: &App, file: Option<Installing>) {
    app.send(&preview::PREVIEW, &preview::on());
    app.send(&windows::FILE, &file);
    policy::start(app);
    library::start(app);
    queue::start(app);
    media::start(app);
    app.manage(Drives::default());
    extensions::start(app);
    account::start(app, file.is_some());
}
