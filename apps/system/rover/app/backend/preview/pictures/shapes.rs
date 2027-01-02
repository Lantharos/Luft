use std::path::Path;

use adler::{App, Event, State, command};
use luft_app::thumbnails;

use super::super::{Latest, readable};

/// How wide and tall pictures are, by their path. Nothing for the ones that can't tell.
pub static SHAPES: Event<Vec<(String, Option<[u32; 2]>)>> = Event::new("shapes");

/// Enough to fill a window, so the first pictures don't wait for the rest.
const BATCH: usize = 80;

#[derive(Default)]
pub struct Shapes(Latest);

fn shape(path: &str) -> Option<[u32; 2]> {
    let nearby = !rover_lib::is_cloud(path) && !rover_lib::servers::is_remote(path);
    (nearby && readable(Path::new(path))).then(|| thumbnails::dimensions(Path::new(path)))?
}

/// Finds out the shapes of pictures, in this order and instead of the ones asked for before.
#[command]
pub fn find_shapes(app: App, shapes: State<Shapes>, mut paths: Vec<String>) {
    shapes.0.run(async move {
        while !paths.is_empty() {
            let rest = paths.split_off(paths.len().min(BATCH));
            let batch = std::mem::replace(&mut paths, rest);
            let found = adler::blocking(move || {
                batch
                    .into_iter()
                    .map(|path| {
                        let shape = shape(&path);
                        (path, shape)
                    })
                    .collect()
            });
            app.emit(&SHAPES, found.await);
        }
    });
}
