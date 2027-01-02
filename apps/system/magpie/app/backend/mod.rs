mod documents;
mod files;
mod fonts;
mod photos;
mod playing;
mod settings;
mod window;

use adler::{Builder, commands, events, topics};

pub use window::shape;

pub fn backend(app: Builder) -> Builder {
    app.plugin(browsing)
        .plugin(pictures)
        .plugin(playback)
        .plugin(reading)
        .plugin(writing)
        .commands(commands![
            settings::change_looks,
            settings::change_visualizer,
            window::keep_awake
        ])
        .topics(topics![settings::LOOKS, settings::VISUALIZER])
        .setup(|app| {
            app.manage(window::Awake::default());
            Ok(())
        })
}

/// Files, and where they are.
fn browsing(app: Builder) -> Builder {
    app.commands(commands![
        files::openable,
        files::other_apps,
        files::open_with,
        files::show_in_folder,
        files::send_file,
        files::folder::read_folder,
        files::library::scan,
    ])
    .events(events![files::folder::FOLDER, files::library::CHANGED])
    .setup(|app| {
        app.manage(files::folder::Following::new(&app));
        app.manage(files::library::Library::new(&app));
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
        files::thumbnails::make_thumbnails,
        files::thumbnails::make_photos,
    ])
    .events(events![
        files::thumbnails::THUMBNAILS,
        files::thumbnails::PHOTOS
    ])
    .setup(|app| {
        app.manage(photos::Photos::default());
        app.manage(files::thumbnails::Thumbnailers::default());
        Ok(())
    })
}

/// Videos and songs.
fn playback(app: Builder) -> Builder {
    app.commands(commands![
        playing::open_player,
        playing::close_player,
        playing::play,
        playing::seek,
        playing::play_at_rate,
        playing::pick_subtitles,
        playing::read_subtitles,
        playing::listen,
        playing::queue_song,
        playing::waveform,
        playing::desktop::report_playback,
        playing::desktop::end_playback,
        playing::films::draw_strip,
        playing::films::look_ahead,
        playing::films::stop_looking_ahead,
        playing::films::film_lengths,
        playing::films::subtitle_files,
        playing::positions::remember_position,
        playing::positions::change_volume,
        files::read_tags,
        files::cover_colors,
    ])
    .topics(topics![
        playing::positions::POSITIONS,
        playing::positions::VOLUME
    ])
    .events(events![playing::desktop::MEDIA])
    .setup(|app| {
        app.manage(playing::Players::default());
        app.manage(playing::desktop::mpris(&app));
        app.manage(playing::films::Strips::default());
        app.manage(playing::films::Ahead::default());
        Ok(())
    })
}

/// PDFs.
fn reading(app: Builder) -> Builder {
    app.commands(commands![
        documents::open_document,
        documents::close_document,
        documents::draw_page,
        documents::forget_pages,
        documents::read_page,
        documents::find_in_document,
    ])
    .setup(|app| {
        app.manage(documents::Documents::default());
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
