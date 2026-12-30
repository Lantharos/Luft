use std::path::Path;

use gio::glib;
use luft_app::thumbnails;

use super::super::{Sender, readable};

/// Enough to fill a window, so the first pictures don't wait for the rest.
const BATCH: usize = 80;

fn shape(path: &str) -> Option<[u32; 2]> {
    let nearby = !rover_lib::is_cloud(path) && !rover_lib::servers::is_remote(path);
    (nearby && readable(Path::new(path))).then(|| thumbnails::dimensions(Path::new(path)))?
}

/// Tells how wide and tall pictures are, in the order they were asked for.
pub fn worker(out: Sender) -> impl FnMut(Vec<String>) {
    let mut job: Option<glib::JoinHandle<()>> = None;
    move |mut paths| {
        if let Some(task) = job.take() {
            task.abort();
        }
        let out = out.clone();
        job = Some(
            glib::MainContext::ref_thread_default().spawn_local(async move {
                while !paths.is_empty() {
                    let rest = paths.split_off(paths.len().min(BATCH));
                    let batch = std::mem::replace(&mut paths, rest);
                    let Ok(found) = gio::spawn_blocking(move || {
                        batch
                            .into_iter()
                            .map(|path| {
                                let shape = shape(&path);
                                (path, shape)
                            })
                            .collect::<Vec<_>>()
                    })
                    .await
                    else {
                        return;
                    };
                    out.send("preview.shapes", &found);
                }
            }),
        );
    }
}
