mod budget;
mod extract;
mod store;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use crate::index::stat::{Stat, stat};
use crate::index::tree::{Changes, Tree};
use budget::{Candidate, Usage, choose};
use extract::{Format, extract, format, indexed_bytes};
pub use store::{FILE, Store, words};
use store::{Known, Written};

const BATCH: usize = 32;
const FORGOTTEN_AT_ONCE: usize = 256;
const SLICE: Duration = Duration::from_secs(1);

struct Document {
    format: Format,
    repository: Option<u32>,
}

pub struct Contents {
    store: Store,
    usage: Usage,
    pending: BTreeMap<String, Document>,
    gone: Vec<PathBuf>,
    stale: bool,
}

impl Contents {
    pub fn new(store: Store) -> Self {
        Self {
            store,
            usage: Usage::default(),
            pending: BTreeMap::new(),
            gone: Vec::new(),
            stale: true,
        }
    }

    pub fn note(&mut self, tree: &Tree, changes: Changes) {
        self.stale |= changes.everything;
        if self.stale {
            return;
        }
        self.gone.extend(changes.gone);
        let pending = changes
            .files
            .into_iter()
            .filter(|&id| tree.is_file(id))
            .filter_map(|id| {
                let format = format(tree.name(id))?;
                let path = tree.path(id).into_os_string().into_string().ok()?;
                let repository = tree.repository(id);
                Some((path, Document { format, repository }))
            });
        self.pending.extend(pending);
    }

    pub fn index(&mut self, tree: &Tree, paused: impl Fn() -> bool) -> rusqlite::Result<bool> {
        let indexed = self.slice(tree, paused);
        if indexed.is_err() {
            self.stale = true;
        }
        indexed
    }

    fn slice(&mut self, tree: &Tree, paused: impl Fn() -> bool) -> rusqlite::Result<bool> {
        let started = Instant::now();
        let interrupted = || paused() || started.elapsed() > SLICE;
        loop {
            if self.stale {
                self.reconcile(tree)?;
                self.stale = false;
            }
            if self.gone.is_empty() && self.pending.is_empty() {
                self.store.give_back()?;
                return Ok(false);
            }
            if interrupted() {
                return Ok(true);
            }
            if self.gone.is_empty() {
                self.write_some()?;
            } else {
                self.forget_some()?;
            }
        }
    }

    fn forget_some(&mut self) -> rusqlite::Result<()> {
        let transaction = self.store.transaction()?;
        let mut left = FORGOTTEN_AT_ONCE;
        while left > 0
            && let Some(path) = self.gone.last()
        {
            let forgotten = store::forget(&transaction, path, left)?;
            if forgotten < left {
                self.gone.pop();
            }
            left -= forgotten.clamp(1, left);
        }
        transaction.commit()
    }

    fn write_some(&mut self) -> rusqlite::Result<()> {
        let transaction = self.store.transaction()?;
        let mut written = Vec::with_capacity(BATCH);
        for (path, document) in (0..BATCH).map_while(|_| self.pending.pop_last()) {
            let Some(file) = renew(&transaction, &path, &document, &mut self.usage)? else {
                continue;
            };
            written.push(file);
            self.stale |= self.usage.overflows(document.repository);
        }
        store::write(&transaction, &written)?;
        transaction.commit()
    }

    fn reconcile(&mut self, tree: &Tree) -> rusqlite::Result<()> {
        let mut candidates = Vec::new();
        tree.files(|file| {
            let Some(format) = format(file.name) else {
                return;
            };
            if indexed_bytes(format, file.size).is_some() {
                candidates.push(Candidate {
                    id: file.id,
                    repository: file.repository,
                    modified: file.modified,
                    size: file.size,
                    format,
                });
            }
        });
        let mut known = self.store.known()?;
        self.usage = Usage::default();
        self.pending.clear();
        for file in choose(candidates) {
            let Ok(path) = tree.path(file.id).into_os_string().into_string() else {
                continue;
            };
            let known = known.remove(&path);
            if let Some(known) = &known {
                let bytes = indexed_bytes(file.format, known.size).unwrap_or(0);
                self.usage.change(file.repository, 0, bytes);
            }
            if !unchanged(known.as_ref(), file.modified, file.size) {
                let document = Document {
                    format: file.format,
                    repository: file.repository,
                };
                self.pending.insert(path, document);
            }
        }
        self.gone = known.into_keys().map(PathBuf::from).collect();
        Ok(())
    }
}

fn renew(
    transaction: &rusqlite::Transaction,
    path: &str,
    document: &Document,
    usage: &mut Usage,
) -> rusqlite::Result<Option<Written>> {
    let stored_bytes = |size| indexed_bytes(document.format, size);
    let info = stat(Path::new(path)).filter(Stat::is_file);
    let Some((info, bytes)) = info.and_then(|info| Some((info, stored_bytes(info.size)?))) else {
        store::remove(transaction, path)?;
        return Ok(None);
    };
    let known = store::stored(transaction, path)?;
    if unchanged(known.as_ref(), info.modified, info.size) {
        return Ok(None);
    }
    let before = known.as_ref().and_then(|known| stored_bytes(known.size));
    usage.change(document.repository, before.unwrap_or(0), bytes);
    Ok(Some(Written {
        id: store::put(transaction, path, info.modified, info.size as i64)?,
        replaced: known.is_some(),
        text: extract(Path::new(path), document.format),
    }))
}

fn unchanged(known: Option<&Known>, modified: i64, size: u64) -> bool {
    known.is_some_and(|known| known.modified == modified && known.size == size)
}
