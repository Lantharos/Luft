use std::cell::RefCell;
use std::collections::HashMap;

use adler::{App, State, Topic, command};
use luft_app::settings;

/// How the keys of a keyboard are arranged.
#[adler::data]
#[derive(Clone, Copy)]
pub enum Geometry {
    Ansi,
    Iso,
    Jis,
}

/// The shape of keyboard each layout was last shown on.
type Shapes = HashMap<String, Geometry>;

pub static SHAPES: Topic<Shapes> = Topic::new("shapes").from_setup();

const FILE: &str = "keyboards/shapes.json";

pub fn manage(app: &App) {
    let shapes = settings::load::<Shapes>(FILE).unwrap_or_default();
    app.send(&SHAPES, &shapes);
    app.manage(RefCell::new(shapes));
}

/// Shows a layout on this shape from now on.
#[command]
pub fn keep_shape(
    app: App,
    shapes: State<RefCell<Shapes>>,
    layout: String,
    shape: Geometry,
) -> Result<(), String> {
    let mut shapes = shapes.borrow_mut();
    shapes.insert(layout, shape);
    app.send(&SHAPES, &*shapes);
    settings::save(FILE, &*shapes)
}
