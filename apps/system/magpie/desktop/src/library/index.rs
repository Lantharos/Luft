use std::collections::HashMap;
use std::path::PathBuf;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::cache;
use crate::folder::Item;

/// What was read from files before, for as long as they stay the same.
pub(super) struct Index<T> {
    file: Option<PathBuf>,
    known: HashMap<String, Known<T>>,
}

#[derive(Serialize, Deserialize)]
struct Known<T> {
    modified: i64,
    size: u64,
    value: T,
}

impl<T: Clone + Serialize + DeserializeOwned> Index<T> {
    pub(super) fn open(name: &str) -> Self {
        let file = cache::folder("library")
            .ok()
            .map(|folder| folder.join(format!("{name}.json")));
        let known = file
            .as_ref()
            .and_then(|file| std::fs::read(file).ok())
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default();
        Self { file, known }
    }

    /// Forgets what no longer holds.
    pub(super) fn keep(&mut self, holds: impl Fn(&T) -> bool) {
        self.known.retain(|_, known| holds(&known.value));
    }

    /// Hands out what is known about these files first, and then what `read` finds out about the rest.
    pub(super) fn go_through(
        mut self,
        items: Vec<Item>,
        batch: usize,
        read: impl Fn(&[Item]) -> Vec<T>,
        give: impl Fn(Vec<(Item, T)>),
    ) {
        let before = self.known.len();
        let mut kept = HashMap::with_capacity(items.len());
        let mut ready = Vec::new();
        let mut unread = Vec::new();
        for item in items {
            match self.known.remove(&item.path) {
                Some(known) if known.modified == item.modified && known.size == item.size => {
                    ready.push((item.clone(), known.value.clone()));
                    kept.insert(item.path, known);
                }
                _ => unread.push(item),
            }
        }
        let changed = !unread.is_empty() || kept.len() != before;
        give(ready);
        while !unread.is_empty() {
            let rest = unread.split_off(unread.len().min(batch));
            let batch = std::mem::replace(&mut unread, rest);
            let values = read(&batch);
            for (item, value) in batch.iter().zip(&values) {
                let known = Known {
                    modified: item.modified,
                    size: item.size,
                    value: value.clone(),
                };
                kept.insert(item.path.clone(), known);
            }
            give(batch.into_iter().zip(values).collect());
        }
        if let Some(file) = self.file.filter(|_| changed)
            && let Ok(data) = serde_json::to_vec(&kept)
        {
            let _ = luft_app::files::replace(&file, &data);
        }
    }
}
