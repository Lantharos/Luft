use std::cell::RefCell;
use std::sync::Arc;

use adler::{Channel, State, Type, command};
use serde::Serialize;
use tempfile::TempDir;
use url::Url;

use super::super::Latest;

/// Pictures a document shows from somewhere else, which are kept while it is open.
#[derive(Default)]
pub struct RemotePictures {
    folder: RefCell<Option<Arc<TempDir>>>,
    loading: Latest,
}

#[derive(Serialize, Type)]
pub struct RemotePicture {
    index: usize,
    /// Where it is now, or nothing when it couldn't be loaded.
    path: Option<String>,
}

fn load(url: &str, index: usize, folder: &TempDir) -> Option<String> {
    let url = Url::parse(url).ok().filter(|url| url.scheme() == "https")?;
    let path = folder.path().join(index.to_string());
    let bytes = luft_software::http::bytes(url.as_str()).ok()?;
    std::fs::write(&path, bytes).ok()?;
    path.into_os_string().into_string().ok()
}

/// Loads pictures by their addresses, one after the other.
#[command]
pub fn load_pictures(
    pictures: State<RemotePictures>,
    urls: Vec<String>,
    told: Channel<RemotePicture>,
) -> Result<(), String> {
    let folder = Arc::new(tempfile::tempdir().map_err(|error| error.to_string())?);
    pictures.folder.replace(Some(folder.clone()));
    pictures.loading.run(async move {
        for (index, url) in urls.into_iter().enumerate() {
            let folder = folder.clone();
            let path = adler::blocking(move || load(&url, index, &folder)).await;
            told.send(RemotePicture { index, path });
        }
    });
    Ok(())
}

#[command]
pub fn forget_pictures(pictures: State<RemotePictures>) {
    pictures.loading.stop();
    pictures.folder.take();
}
