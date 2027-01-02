mod engine;
mod input;
mod links;
mod look;
mod notice;
mod opening;
mod session;
mod settings;
mod shell;
mod status;
mod terminals;
mod view;

use std::cell::RefCell;

use adler::{App, Builder, commands, events, topics};
use gio::glib::MainContext;

use look::Desktop;
use opening::Opening;
use settings::Settings;
use status::Report;
use terminals::Terminals;

/// What runs in Terminal's window.
pub fn backend(app: Builder) -> Builder {
    app.commands(commands![
        terminals::open_terminal,
        terminals::close_terminal,
        terminals::programs_in,
        view::fit,
        view::set_sight,
        view::scroll_to,
        view::scroll_to_command,
        view::find_text,
        view::find_next,
        view::stop_finding,
        view::select_all,
        view::copy_selection,
        view::clear,
        input::press,
        input::type_text,
        input::compose,
        input::paste,
        input::point,
        input::turn_wheel,
        input::give_clipboard,
        settings::change_settings,
        links::follow_link,
        notice::send_notice,
    ])
    .topics(topics![
        status::STATUSES,
        settings::SETTINGS,
        terminals::SYSTEM,
        look::SHADES,
        look::WALLPAPER,
        opening::FIRST_OPENING,
    ])
    .events(events![
        opening::OPENED,
        status::COPIED,
        status::CLIPBOARD_ASKED,
        status::COMMAND_FINISHED,
        status::NOTIFIED,
        notice::NOTICE_CLICKED,
    ])
    .executor(|app| MainContext::new().block_on(app))
    .setup(|app| {
        start(&app)?;
        Ok(())
    })
    .on_launch(|app, launch| app.emit(&opening::OPENED, Opening::of(launch)))
}

fn start(app: &App) -> adler::Result {
    engine::pictures::read_png()?;
    app.send(&opening::FIRST_OPENING, &Opening::of(&app.launch()));
    app.send(&terminals::SYSTEM, &terminals::System::current());
    app.send(&look::WALLPAPER, &look::Wallpaper::current());
    let settings = Settings::load();
    app.send(&settings::SETTINGS, &settings);
    let terminals = app.manage(Terminals {
        app: app.clone(),
        report: Report::new(app.clone()),
        desktop: Desktop::new(),
        settings: RefCell::new(settings),
        sessions: RefCell::default(),
    });
    terminals.dress();
    terminals.desktop.on_change({
        let app = app.clone();
        move || app.state::<Terminals>().dress()
    });
    Ok(())
}
