use std::sync::Arc;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::thread;

use super::state::Store;

fn spawn<T: Send + 'static>(work: impl FnOnce(Receiver<T>) + Send + 'static) -> Sender<T> {
    let (requests, queue) = channel();
    thread::spawn(move || work(queue));
    requests
}

/// Works through everything it's asked, one after the other.
pub fn ordered<T: Send + 'static>(
    store: &Arc<Store>,
    mut work: impl FnMut(&Store, T) + Send + 'static,
) -> Sender<T> {
    let store = store.clone();
    spawn(move |queue| {
        while let Ok(request) = queue.recv() {
            work(&store, request);
        }
    })
}

/// Skips to the last thing it was asked, for a page the person may have left already.
pub fn latest<T: Send + 'static>(
    store: &Arc<Store>,
    mut work: impl FnMut(&Store, T) + Send + 'static,
) -> Sender<T> {
    let store = store.clone();
    spawn(move |queue| {
        while let Ok(request) = queue.recv() {
            work(&store, queue.try_iter().last().unwrap_or(request));
        }
    })
}
