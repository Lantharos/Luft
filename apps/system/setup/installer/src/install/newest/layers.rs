use std::collections::HashMap;
use std::fs::DirBuilder;
use std::os::unix::fs::DirBuilderExt;
use std::path::Path;
use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::task::{Context as TaskContext, Poll};

use anyhow::{Context, Result};
use composefs::erofs::format::{FormatConfig, FormatVersion};
use composefs::fsverity::{Algorithm, Sha512HashValue};
use composefs::repository::{Repository, RepositoryConfig};
use composefs_oci::layer::{decompress_async, import_tar_async};
use composefs_oci::{layer_content_id, write_config_raw};
use tokio::io::{AsyncRead, AsyncReadExt, ReadBuf};

use super::images::{Image, Layer};

pub type Store = Arc<Repository<Sha512HashValue>>;

const REPOSITORY: &str = "composefs";

/// Opens the new system's composefs repository the way bootc makes it, so bootc finds
/// the layers put there and only adds what's missing.
pub fn open(root: &Path) -> Result<Store> {
    DirBuilder::new()
        .mode(0o700)
        .recursive(true)
        .create(root.join(REPOSITORY))?;
    let mut config = RepositoryConfig::new(Algorithm::SHA512);
    config.erofs_formats = FormatConfig {
        default: FormatVersion::V1,
        extra: [FormatVersion::V2].into(),
    };
    let root = std::fs::File::open(root)?;
    let (repository, _) = Repository::ensure_path(&root, REPOSITORY, config)?;
    Ok(Arc::new(repository))
}

pub fn has(store: &Store, layer: &Layer) -> Result<bool> {
    Ok(store
        .has_stream(&layer_content_id(&layer.diff_id))?
        .is_some())
}

/// Copies `layer` of `image` into `store`, counting the bytes read from where the image is.
pub async fn import(store: &Store, image: &Image, layer: &Layer, read: &AtomicU64) -> Result<()> {
    if has(store, layer)? {
        read.fetch_add(layer.size, Ordering::Relaxed);
        return Ok(());
    }
    let (blob, finished) = image
        .proxy
        .get_blob(&image.opened, &layer.blob, layer.size)
        .await?;
    let counted = Counted {
        inner: blob.take(layer.size),
        read,
    };
    let tar = decompress_async(counted, &layer.media_type)?;
    let (imported, finished) = tokio::join!(import_tar_async(Arc::clone(store), tar), finished);
    finished.with_context(|| format!("Layer {} didn't arrive whole", layer.diff_id))?;
    let (object, _) = imported?;
    store
        .register_stream(&object, &layer_content_id(&layer.diff_id), None)
        .await
}

/// Records the image's configuration next to its layers, which all have to be in `store`.
pub fn describe(store: &Store, image: &Image) -> Result<()> {
    let layers = image
        .layers
        .iter()
        .map(|layer| {
            let object = store
                .has_stream(&layer_content_id(&layer.diff_id))?
                .with_context(|| format!("Layer {} is missing", layer.diff_id))?;
            Ok((Box::from(layer.diff_id.as_ref()), object))
        })
        .collect::<Result<HashMap<_, _>>>()?;
    write_config_raw(
        store,
        &image.raw_config,
        layers,
        None,
        None,
        &HashMap::new(),
    )?;
    Ok(())
}

struct Counted<'a, R> {
    inner: R,
    read: &'a AtomicU64,
}

impl<R: AsyncRead + Unpin> AsyncRead for Counted<'_, R> {
    fn poll_read(
        mut self: Pin<&mut Self>,
        context: &mut TaskContext<'_>,
        buffer: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        let before = buffer.filled().len();
        let polled = Pin::new(&mut self.inner).poll_read(context, buffer);
        self.read
            .fetch_add((buffer.filled().len() - before) as u64, Ordering::Relaxed);
        polled
    }
}
