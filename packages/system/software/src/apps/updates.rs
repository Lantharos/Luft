use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, Seek, Write};

use crate::apps::appimage::{self, AppImage, Available};

/// The newer versions of AppImages that update themselves, leaving out the `managed` ones.
pub fn appimages(managed: &HashSet<String>) -> Vec<(AppImage, Available)> {
    let apps: Vec<AppImage> = appimage::list()
        .into_iter()
        .filter(|app| app.updatable && !managed.contains(&app.id))
        .collect();
    std::thread::scope(|scope| {
        let checks: Vec<_> = apps
            .into_iter()
            .map(|app| {
                scope.spawn(move || {
                    appimage::check(&app)
                        .ok()
                        .flatten()
                        .map(|available| (app, available))
                })
            })
            .collect();
        checks
            .into_iter()
            .filter_map(|check| check.join().ok().flatten())
            .collect()
    })
}

fn record() -> io::Result<File> {
    let folder = dirs::state_dir().unwrap_or_default().join("luft");
    fs::create_dir_all(&folder)?;
    let record = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(folder.join("app-updates"))?;
    record.lock()?;
    Ok(record)
}

fn keep(record: &mut File, keys: &[&str]) -> io::Result<()> {
    record.set_len(0)?;
    record.rewind()?;
    record.write_all(keys.join("\n").as_bytes())
}

/// Remembers the updates Schelf found, by key, so other programs can say how many wait
/// without looking for them.
pub fn remember(keys: &[&str]) -> io::Result<()> {
    keep(&mut record()?, keys)
}

/// Leaves out updates that are installed, or whose app is gone.
pub fn forget<K: AsRef<str>>(keys: &[K]) -> io::Result<()> {
    let mut record = record()?;
    let known = io::read_to_string(&record)?;
    let left: Vec<&str> = known
        .lines()
        .filter(|known| keys.iter().all(|key| key.as_ref() != *known))
        .collect();
    keep(&mut record, &left)
}

/// How many updates Schelf last found that aren't installed yet.
pub fn waiting() -> io::Result<usize> {
    Ok(io::read_to_string(record()?)?.lines().count())
}
