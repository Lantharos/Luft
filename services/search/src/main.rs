mod contents;
mod index;
mod names;
mod power;
mod service;

use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::{Arc, Mutex, RwLock};
use std::thread;

use futures_util::StreamExt;
use tokio::signal::unix::{SignalKind, signal};
use tokio::sync::oneshot;
use zbus::Connection;
use zbus::fdo::DBusProxy;

use contents::{Contents, Store};
use index::tree::Tree;
use index::{Indexer, Wake};
use names::Names;
use service::{NAME, PATH, Search};

fn home() -> PathBuf {
    env::var_os("HOME")
        .map(PathBuf::from)
        .expect("HOME is set in a session")
}

fn database(home: &std::path::Path) -> std::io::Result<PathBuf> {
    let cache = env::var_os("XDG_CACHE_HOME").map_or_else(|| home.join(".cache"), PathBuf::from);
    let folder = cache.join("kestrel").join("search");
    fs::create_dir_all(&folder)?;
    for entry in fs::read_dir(&folder)? {
        let entry = entry?;
        if !entry
            .file_name()
            .to_string_lossy()
            .starts_with(contents::FILE)
        {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(folder.join(contents::FILE))
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    luft_dbus::panics::report();
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Couldn't serve {NAME}: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), Box<dyn std::error::Error>> {
    let home = home();
    let database = database(&home)?;
    let tree = Tree::new(home).ok_or("the home folder can't be read")?;
    let names = Arc::new(RwLock::new(Arc::new(Names::default())));
    let wake = Wake::new()?;
    let indexer = Indexer {
        tree,
        contents: Contents::new(Store::open(&database)?),
        names: names.clone(),
        wake: wake.clone(),
    };
    let search = Search {
        names,
        store: Arc::new(Mutex::new(Store::open(&database)?)),
        wake: wake.clone(),
    };
    tokio::spawn(async move {
        if let Err(error) = power::follow(&wake).await {
            wake.power(false);
            eprintln!("Couldn't follow the power source, indexing as if plugged in: {error}");
        }
    });
    let (result, stopped) = oneshot::channel();
    thread::Builder::new()
        .name("indexer".into())
        .spawn(move || {
            let _ = result.send(indexer.run());
        })?;

    let session = Connection::session().await?;
    session.object_server().at(PATH, search).await?;
    let mut lost = DBusProxy::new(&session)
        .await?
        .receive_name_lost_with_args(&[(0, NAME)])
        .await?;
    session.request_name(NAME).await?;
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    tokio::select! {
        result = stopped => result??,
        _ = terminate.recv() => {}
        _ = interrupt.recv() => {}
        _ = lost.next() => {}
    }
    Ok(())
}
