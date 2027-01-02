use std::cell::RefCell;
use std::path::PathBuf;

use adler::{App, State, Topic, command};
use keyboards_lib::sources::{self, Sources};
use keyboards_lib::{Library, Made};
use serde::Serialize;
use tokio::sync::Mutex;

/// Everything that was made with Keyboards.
pub static LIBRARY: Topic<Library> = Topic::new("library").from_setup();
/// What the person types with, unless the desktop has no input sources.
pub static SOURCES: Topic<Sources> = Topic::new("sources");

/// Where the library is kept. One thing works on it at a time, in the order they were asked for.
pub struct Shelf {
    turn: Mutex<()>,
    told: RefCell<Library>,
}

impl Shelf {
    /// Does something with the library that leaves it as it is.
    pub async fn read<T: Send + 'static>(&self, work: impl FnOnce() -> T + Send + 'static) -> T {
        let _turn = self.turn.lock().await;
        adler::blocking(work).await
    }

    /// Changes the library, and tells the interface what’s in it then.
    pub async fn change<T: Send + 'static>(
        &self,
        app: &App,
        work: impl FnOnce() -> T + Send + 'static,
    ) -> T {
        let _turn = self.turn.lock().await;
        let (done, library) = adler::blocking(|| (work(), Library::read())).await;
        if *self.told.borrow() != library {
            app.send(&LIBRARY, &library);
            self.told.replace(library);
        }
        done
    }
}

pub fn follow(app: &App) {
    let library = Library::read();
    app.send(&LIBRARY, &library);
    app.manage(Shelf {
        turn: Mutex::default(),
        told: RefCell::new(library),
    });
    let app = app.clone();
    adler::spawn(async move {
        let told = app.clone();
        app.manage(sources::watch(move |now| told.send(&SOURCES, &now)));
    });
}

/// What came of the files that were opened.
#[derive(Serialize, adler::Type)]
pub struct Imported {
    made: Vec<Made>,
    /// Why others couldn’t be read.
    problems: Vec<String>,
}

/// Adds the layouts and input methods in these files.
#[command]
pub async fn import_files(app: App, shelf: State<Shelf>, files: Vec<PathBuf>) -> Imported {
    shelf
        .change(&app, move || {
            let mut imported = Imported {
                made: Vec::new(),
                problems: Vec::new(),
            };
            for file in files {
                match keyboards_lib::import(&file) {
                    Ok(made) => imported.made.push(made),
                    Err(problem) => imported.problems.push(problem),
                }
            }
            imported
        })
        .await
}

#[command]
pub async fn delete_made(app: App, shelf: State<Shelf>, made: Made) -> Result<(), String> {
    shelf.change(&app, move || made.delete()).await
}

/// Lets the person type with it from now on.
#[command]
pub async fn add_to_sources(shelf: State<Shelf>, made: Made) -> Result<(), String> {
    shelf.read(move || sources::add(&made)).await
}

#[command]
pub async fn remove_from_sources(shelf: State<Shelf>, made: Made) -> Result<(), String> {
    shelf.read(move || sources::remove(&made)).await
}
