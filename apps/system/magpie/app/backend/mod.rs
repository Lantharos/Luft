mod files;
mod folder;
mod fonts;
mod library;
mod photos;
mod settings;
mod thumbnails;
mod window;

use adler::{Builder, commands, events, topics};

pub use window::shape;

pub fn backend(app: Builder) -> Builder {
    app.plugin(files)
        .plugin(pictures)
        .plugin(writing)
        .commands(commands![settings::change_looks, window::keep_awake])
        .topics(topics![settings::LOOKS])
        .setup(|app| {
            app.manage(window::Awake::default());
            Ok(())
        })
}

/// Files, and where they are.
fn files(app: Builder) -> Builder {
    app.commands(commands![
        files::openable,
        files::other_apps,
        files::open_with,
        files::show_in_folder,
        files::send_file,
        folder::read_folder,
        library::scan,
    ])
    .events(events![folder::FOLDER, library::CHANGED])
    .setup(|app| {
        app.manage(folder::Following::new(&app));
        app.manage(library::Library::new(&app));
        Ok(())
    })
}

/// Photos, and small pictures of everything else.
fn pictures(app: Builder) -> Builder {
    app.commands(commands![
        photos::open_photo,
        photos::draw_photo,
        photos::move_photo,
        photos::close_photo,
        photos::photo_details,
        photos::photo_as_png,
        photos::set_wallpaper,
        thumbnails::make_thumbnails,
        thumbnails::make_photos,
    ])
    .events(events![thumbnails::THUMBNAILS, thumbnails::PHOTOS])
    .setup(|app| {
        app.manage(photos::Photos::default());
        app.manage(thumbnails::Thumbnailers::default());
        Ok(())
    })
}

fn writing(app: Builder) -> Builder {
    app.commands(commands![
        fonts::read_font,
        fonts::show_face,
        fonts::hide_face,
        fonts::font_status,
        fonts::install_font,
        fonts::remove_font,
        fonts::use_font,
    ])
    .setup(|app| {
        app.manage(fonts::Faces::default());
        Ok(())
    })
}
