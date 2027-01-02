//! Files an app in a sandbox hands over, which it only knows by where the
//! document portal shows them to it.

use std::collections::HashMap;
use std::path::Path;

use anyhow::{Context, Result};
use luft_dbus_macros::introspect;
use zbus::{Connection, proxy};

const SHOWN: &str = "doc";

#[introspect]
#[proxy(
    interface = "org.freedesktop.portal.Documents",
    default_service = "org.freedesktop.portal.Documents",
    default_path = "/org/freedesktop/portal/documents"
)]
trait Documents {
    fn get_host_paths(&self, documents: &[&str]) -> zbus::Result<HashMap<String, Vec<u8>>>;
}

/// Where the file at `path` really is, so that a machine keeps it at full
/// speed and after the app that chose it went.
pub async fn real(bus: &Connection, runtime: &Path, path: String) -> Result<String> {
    let Some(document) = Path::new(&path)
        .strip_prefix(runtime.join(SHOWN))
        .ok()
        .and_then(|shown| shown.iter().next()?.to_str())
    else {
        return Ok(path);
    };
    let mut paths = DocumentsProxy::new(bus)
        .await?
        .get_host_paths(&[document])
        .await?;
    let mut real = paths
        .remove(document)
        .context("The document portal doesn't know that file")?;
    real.retain(|&byte| byte != 0);
    Ok(String::from_utf8(real)?)
}
