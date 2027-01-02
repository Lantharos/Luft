mod layouts;
mod library;
mod methods;
mod shapes;
mod typing;

use adler::{Builder, commands, topics};

/// What the interface asks of the keyboard layouts and input methods.
pub fn backend(app: Builder) -> Builder {
    app.commands(commands![
        library::import_files,
        library::delete_made,
        library::add_to_sources,
        library::remove_from_sources,
        layouts::system_layouts,
        layouts::standard_dead_keys,
        layouts::open_layout,
        layouts::view_layout,
        layouts::create_layout,
        layouts::save_layout,
        layouts::import_layout,
        layouts::export_layout,
        layouts::free_keysym,
        layouts::sign_for,
        layouts::sign_named,
        layouts::all_characters,
        methods::open_method,
        methods::create_method,
        methods::save_method,
        methods::import_method,
        methods::export_method,
        shapes::keep_shape,
        typing::try_layout,
        typing::type_key,
        typing::try_method,
        typing::type_with_method,
        typing::pick_candidate,
    ])
    .topics(topics![library::LIBRARY, library::SOURCES, shapes::SHAPES])
    .setup(|app| {
        library::follow(&app);
        shapes::manage(&app);
        typing::manage(&app);
        Ok(())
    })
}
