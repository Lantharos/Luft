pub(super) mod folders;
pub(super) mod shapes;

use std::sync::Arc;

use gio::glib;
use tempfile::TempDir;
use url::Url;

use super::Sender;

pub(super) struct Pictures {
    task: glib::JoinHandle<()>,
    _folder: Arc<TempDir>,
}

impl Pictures {
    pub(super) fn load(out: Sender, id: u32, urls: Vec<String>) -> Option<Self> {
        let folder = Arc::new(tempfile::tempdir().ok()?);
        let destination = folder.clone();
        let task = glib::MainContext::ref_thread_default().spawn_local(async move {
            for (index, url) in urls.into_iter().enumerate() {
                let dir = destination.clone();
                let result = gio::spawn_blocking(move || {
                    let url = Url::parse(&url).ok()?;
                    if url.scheme() != "https" {
                        return None;
                    }
                    let path = dir.path().join(index.to_string());
                    let bytes = luft_software::http::bytes(url.as_str()).ok()?;
                    std::fs::write(&path, bytes).ok()?;
                    Some(path)
                })
                .await;
                out.send("preview.picture", &(id, index, result.ok().flatten()));
            }
        });
        Some(Self {
            task,
            _folder: folder,
        })
    }
}

impl Drop for Pictures {
    fn drop(&mut self) {
        self.task.abort();
    }
}
