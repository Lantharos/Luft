use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use adler::Type;
use gio::glib::{self, FilenameCollationKey};
use gio::prelude::*;
use gio::{Cancellable, File, FileQueryInfoFlags, IOErrorEnum};
use luft_i18n::t;
use rover_lib::vaults;
use serde::{Serialize, Serializer};

use super::entry::{ATTRIBUTES, Entry};
use crate::apps::rover::L10N;

#[derive(PartialEq, Eq, PartialOrd, Ord)]
enum Rank {
    Newest(Reverse<Option<i64>>),
    Name(bool, FilenameCollationKey),
}

impl Rank {
    fn new(folder: &File, entry: &Entry) -> Self {
        if folder.has_uri_scheme("trash") {
            Self::Newest(Reverse(entry.deleted()))
        } else if folder.has_uri_scheme("recent") {
            Self::Newest(Reverse(Some(entry.timestamp as i64)))
        } else {
            Self::Name(!entry.directory, FilenameCollationKey::from(&entry.name))
        }
    }
}

/// What's in a folder, in the order it's shown. The interface is told about it without copying it.
#[derive(Clone)]
pub struct Listing {
    folder: File,
    items: Arc<Vec<(Rank, Entry)>>,
}

/// How files look now, by address, with nothing for the ones that are gone.
pub type Looks = HashMap<String, Option<Entry>>;

/// What's different about a folder: what left it, then what goes where among the rest.
#[derive(Serialize, Type)]
pub struct Patch {
    pub gone: Vec<String>,
    pub added: Vec<(usize, Entry)>,
}

impl PartialEq for Listing {
    fn eq(&self, other: &Self) -> bool {
        self.entries().eq(other.entries())
    }
}

impl Serialize for Listing {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_seq(self.entries())
    }
}

impl Listing {
    pub fn read(folder: &File, cancel: &Cancellable) -> Result<Self, glib::Error> {
        if folder
            .path()
            .is_some_and(|path| vaults::inside_locked(&path))
        {
            return Err(glib::Error::new(
                IOErrorEnum::PermissionDenied,
                &t!(L10N, "rover-chooser-confined"),
            ));
        }
        let files =
            folder.enumerate_children(ATTRIBUTES, FileQueryInfoFlags::NONE, Some(cancel))?;
        let mut items = Vec::new();
        while let Some(info) = files.next_file(Some(cancel))? {
            let entry = Entry::new(folder, info);
            items.push((Rank::new(folder, &entry), entry));
        }
        show_unlocked(&mut items);
        items.sort_by(|(a, _), (b, _)| a.cmp(b));
        Ok(Self {
            folder: folder.clone(),
            items: Arc::new(items),
        })
    }

    pub fn empty(folder: &File) -> Self {
        Self {
            folder: folder.clone(),
            items: Arc::default(),
        }
    }

    pub fn entries(&self) -> impl Iterator<Item = &Entry> {
        self.items.iter().map(|(_, entry)| entry)
    }

    fn items(&mut self) -> &mut Vec<(Rank, Entry)> {
        Arc::get_mut(&mut self.items).expect("the interface is done with it once it was told")
    }

    pub fn retain(&mut self, keep: impl Fn(&Entry) -> bool) {
        self.items().retain(|(_, entry)| keep(entry));
    }

    /// Takes in how some of the files look now, or that they're gone.
    pub fn update(&mut self, mut now: Looks) -> Option<Patch> {
        let folder = self.folder.clone();
        let items = self.items();
        let mut gone = Vec::new();
        items.retain(|(_, entry)| match now.get(&entry.uri) {
            None => true,
            Some(Some(new)) if new == entry => {
                now.remove(&entry.uri);
                true
            }
            Some(_) => {
                gone.push(entry.uri.clone());
                false
            }
        });
        let mut arrived = HashSet::new();
        for entry in now.into_values().flatten() {
            arrived.insert(entry.uri.clone());
            let rank = Rank::new(&folder, &entry);
            let at = items.partition_point(|(other, _)| *other <= rank);
            items.insert(at, (rank, entry));
        }
        (!gone.is_empty() || !arrived.is_empty()).then(|| Patch {
            gone,
            added: self
                .entries()
                .enumerate()
                .filter(|(_, entry)| arrived.contains(&entry.uri))
                .map(|(at, entry)| (at, entry.clone()))
                .collect(),
        })
    }
}

/// Leaves out the locked folders whose files show beside them.
fn show_unlocked(items: &mut Vec<(Rank, Entry)>) {
    let unlocked: Vec<_> = vaults::open_folders()
        .iter()
        .map(|path| File::for_path(path).uri())
        .collect();
    if unlocked.is_empty() {
        return;
    }
    let open = |uri: &str| unlocked.iter().any(|folder| folder == uri);
    items.retain_mut(|(_, entry)| {
        entry.unlocked = open(&entry.uri);
        !entry.uri.strip_suffix(".vault").is_some_and(open)
    });
}

/// How a file looks now, or nothing when it's gone.
pub fn look(folder: &File, name: &Path) -> (String, Option<Entry>) {
    let file = folder.child(name);
    let info = file.query_info(ATTRIBUTES, FileQueryInfoFlags::NONE, Cancellable::NONE);
    (
        file.uri().into(),
        info.ok().map(|info| Entry::new(folder, info)),
    )
}

/// Whether opening or locking an encrypted folder may have changed what shows.
pub fn concerns_vault(folder: &File, names: &HashSet<PathBuf>) -> bool {
    let unlocked = vaults::open_folders();
    names.iter().any(|name| {
        name.extension()
            .is_some_and(|extension| extension == "vault")
            || folder
                .child(name)
                .path()
                .is_some_and(|path| unlocked.iter().any(|open| path == Path::new(open)))
            || folder
                .child(name.with_added_extension("vault"))
                .query_exists(Cancellable::NONE)
    })
}
