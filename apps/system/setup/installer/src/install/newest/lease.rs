use std::sync::mpsc;

use anyhow::Result;
use containers_image_proxy::{ImageProxy, ImageProxyConfig};
use tokio::runtime::Handle;
use tokio::sync::oneshot;

/// Keeps a skopeo started with `--pdeathsig` running. It's the child of a thread of its own,
/// which ends when the lease is dropped, and the kernel then stops skopeo, even one stuck on a
/// connection that went quiet.
pub struct Lease {
    _ends_with: mpsc::Sender<()>,
}

pub async fn proxy(config: ImageProxyConfig) -> Result<(ImageProxy, Lease)> {
    let (started, proxy) = oneshot::channel();
    let (lease, ended) = mpsc::channel::<()>();
    let runtime = Handle::current();
    std::thread::spawn(move || {
        _ = started.send(runtime.block_on(ImageProxy::new_with_config(config)));
        _ = ended.recv();
    });
    Ok((proxy.await??, Lease { _ends_with: lease }))
}
