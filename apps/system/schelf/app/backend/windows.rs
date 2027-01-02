use std::path::Path;

use adler::{Builder, Instance, Launch, Topic, Type};
use luft_dbus::runtime;
use luft_software::apps::{folder, program};
use serde::Serialize;
use tokio::task::{JoinSet, spawn_blocking};

use super::{preview, queue};

const PAGES: &str = "schelf:";

/// A file to install, and why the program in it didn't start.
#[derive(Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Installing {
    path: String,
    run_error: Option<String>,
}

/// The file this window is for, unless it's the store's.
pub static FILE: Topic<Option<Installing>> = Topic::new("file").from_setup();

/// Shows a window for everything Schelf is opened with, and ends with the last one.
pub fn run() -> adler::Result {
    #[cfg(debug_assertions)]
    if std::env::var_os("ADLER_BINDINGS").is_some() {
        return store(Launch::default()).run();
    }
    runtime::block_on(serve())
}

fn name() -> &'static str {
    if preview::on() {
        "com.lantharos.schelf.preview"
    } else {
        "com.lantharos.schelf"
    }
}

async fn serve() -> adler::Result {
    let mut launch = Launch::of_process();
    let Some(mut instance) = Instance::claim(name(), &launch).await? else {
        return Ok(());
    };
    let mut windows = JoinSet::new();
    loop {
        for window in spawn_blocking(move || wanted(launch)).await? {
            windows.spawn_blocking(move || {
                let closed = window.run();
                queue::settle();
                closed
            });
        }
        launch = loop {
            tokio::select! {
                biased;
                launch = instance.next() => break launch,
                closed = windows.join_next() => match closed {
                    Some(closed) => {
                        if let Err(error) = closed? {
                            eprintln!("Schelf could not show a window: {error}");
                        }
                    }
                    None => return Ok(()),
                },
            }
        };
    }
}

/// The windows to open for a launch. A program that's allowed already starts instead.
fn wanted(launch: Launch) -> Vec<Builder> {
    let page = launch.links.iter().find(|link| link.starts_with(PAGES));
    let files: Vec<_> = launch
        .files
        .iter()
        .filter(|path| path.is_file() || folder::is_app(path))
        .collect();
    let store = (page.is_some() || files.is_empty()).then(|| {
        store(Launch::new(
            page.map(Into::into),
            launch.folder.clone(),
            launch.token.clone(),
        ))
    });
    let mut token = launch.token.clone().filter(|_| store.is_none());
    files
        .into_iter()
        .filter_map(|path| installing(path, launch.token.as_deref()))
        .map(|file| installer(file, Launch::new([], launch.folder.clone(), token.take())))
        .chain(store)
        .collect()
}

fn installing(path: &Path, token: Option<&str>) -> Option<Installing> {
    let allowed = !preview::on() && program::allowed(path);
    let path = path.to_string_lossy().into_owned();
    let run_error = if allowed {
        Some(schelf_lib::run_program(&path, token).err()?)
    } else {
        None
    };
    Some(Installing { path, run_error })
}

fn store(launch: Launch) -> Builder {
    adler::app!("schelf")
        .plugin(crate::luft)
        .plugin(|app| super::backend(app, None))
        .instance(format!("{}.store", name()))
        .launch(launch)
}

fn installer(file: Installing, launch: Launch) -> Builder {
    let title = Path::new(&file.path).file_name().unwrap_or_default();
    let title = title.to_string_lossy().into_owned();
    adler::app!("schelf")
        .plugin(crate::luft)
        .plugin(|app| super::backend(app, Some(file)))
        .many_instances()
        .title(title)
        .size(496, 396)
        .app_id("com.lantharos.schelf.parcel")
        .never_restored()
        .launch(launch)
}
