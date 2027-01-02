mod library;
mod machines;
mod pictures;
mod screen;
mod window;

use adler::{Builder, commands, events, topics};

use library::Library;
use pictures::Pictures;
use screen::Stage;
pub use window::{Alone, alone};

/// The machines of this computer, or only one of them, and the screen of the one that is open.
pub fn backend(app: Builder, only: Option<String>) -> Builder {
    app.commands(commands![
        library::follow,
        library::watch,
        machines::host,
        machines::choose_disc,
        machines::create_machine,
        machines::change_machine,
        machines::delete_machine,
        machines::fork_machine,
        machines::take_over,
        machines::start_machine,
        machines::stop_machine,
        machines::restart_machine,
        machines::pause_machine,
        machines::resume_machine,
        machines::sleep_machine,
        machines::take_snapshot,
        machines::restore_snapshot,
        machines::fork_snapshot,
        machines::delete_snapshot,
        machines::type_password,
        pictures::load_snapshots,
        pictures::look_at,
        screen::show_screen,
        window::pop_out,
    ])
    .topics(topics![
        library::MACHINES,
        library::FAILURE,
        pictures::PICTURED,
        pictures::LOOKED,
        screen::SCREEN,
        screen::POINTER,
        window::ONLY,
    ])
    .events(events![screen::ENDED])
    .setup(move |app| {
        app.send(&window::ONLY, &only);
        app.manage(Pictures::new(&app));
        app.manage(Stage::start(&app));
        library::follow(app.manage(Library::new(&app, only)));
        Ok(())
    })
}
