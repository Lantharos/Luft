//! What a holder watches in the session: the screen locking, and which
//! windows are open.

use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use futures_util::StreamExt;
use zbus::{Connection, Proxy};

const SCREEN_SAVER: &str = "org.freedesktop.ScreenSaver";
const SCREEN_SAVER_PATH: &str = "/org/freedesktop/ScreenSaver";
const KESTREL: &str = "com.lantharos.Kestrel";
const OPEN_WINDOWS_PATH: &str = "/com/lantharos/Kestrel/OpenWindows";
const OPEN_WINDOWS: &str = "com.lantharos.Kestrel.OpenWindows";
const DOCUMENTS: &str = "org.freedesktop.portal.Documents";
const DOCUMENTS_PATH: &str = "/org/freedesktop/portal/documents";
const REPLACED: &[u8] = b" (deleted)";

/// Returns once the screen locks, at once if it already is. Without a screen
/// saver to ask, it never returns.
pub async fn screen_locked(connection: &Connection) {
    let watched = async {
        let proxy = Proxy::new(connection, SCREEN_SAVER, SCREEN_SAVER_PATH, SCREEN_SAVER).await?;
        let mut changes = proxy.receive_signal("ActiveChanged").await?;
        if proxy.call::<_, _, bool>("GetActive", &()).await? {
            return Ok(());
        }
        while let Some(change) = changes.next().await {
            if change.body().deserialize::<bool>()? {
                return Ok(());
            }
        }
        Err(zbus::Error::InvalidReply)
    };
    if watched.await.is_err() {
        std::future::pending::<()>().await;
    }
}

/// Subscribes to `com.lantharos.Kestrel.OpenWindows.Changed` when Kestrel is
/// reachable.
pub async fn watch_windows(connection: &Connection) -> Option<zbus::proxy::SignalStream<'static>> {
    let proxy = Proxy::new(connection, KESTREL, OPEN_WINDOWS_PATH, OPEN_WINDOWS)
        .await
        .ok()?;
    proxy.receive_signal("Changed").await.ok()
}

/// The titles of every open window.
pub async fn window_titles(connection: &Connection) -> Vec<String> {
    connection
        .call_method(
            Some(KESTREL),
            OPEN_WINDOWS_PATH,
            Some(OPEN_WINDOWS),
            "List",
            &(),
        )
        .await
        .and_then(|reply| {
            reply
                .body()
                .deserialize::<HashMap<String, Vec<(u32, String, bool)>>>()
        })
        .map(|apps| {
            apps.into_values()
                .flatten()
                .map(|(_, title, _)| title)
                .collect()
        })
        .unwrap_or_default()
}

/// Where the document portal shows `path` to sandboxed apps, when an app was
/// handed it that way.
pub async fn portal_document(connection: &Connection, path: &Path) -> Option<(String, PathBuf)> {
    let proxy = Proxy::new(connection, DOCUMENTS, DOCUMENTS_PATH, DOCUMENTS)
        .await
        .ok()?;
    let mut name = path.as_os_str().as_encoded_bytes().to_vec();
    name.push(0);
    let id: String = proxy.call("Lookup", &(name,)).await.ok()?;
    if id.is_empty() {
        return None;
    }
    let mount: Vec<u8> = proxy.call("GetMountPoint", &()).await.ok()?;
    let mount = mount.strip_suffix(&[0]).unwrap_or(&mount);
    let shown = Path::new(OsStr::from_bytes(mount))
        .join(&id)
        .join(path.file_name()?);
    Some((id, shown))
}

/// Takes `path` out of the document portal, so no record of it stays behind.
pub async fn forget_document(connection: &Connection, id: &str) {
    if let Ok(proxy) = Proxy::new(connection, DOCUMENTS, DOCUMENTS_PATH, DOCUMENTS).await {
        let _ = proxy.call::<_, _, ()>("Delete", &(id,)).await;
    }
}

/// Whether `target`, where a descriptor leads, is `path`, or what `path` was
/// before an app saved over it by renaming a new file into its place.
fn holds(target: &Path, path: &Path) -> bool {
    target == path
        || target
            .as_os_str()
            .as_encoded_bytes()
            .strip_suffix(REPLACED)
            .is_some_and(|before| before == path.as_os_str().as_encoded_bytes())
}

/// Whether any of this person's processes has one of `paths` open.
pub fn open_anywhere(paths: &[PathBuf]) -> bool {
    let me = unsafe { libc::getuid() };
    let Ok(processes) = fs::read_dir("/proc") else {
        return false;
    };
    processes
        .flatten()
        .filter(|process| {
            process
                .file_name()
                .as_bytes()
                .first()
                .is_some_and(u8::is_ascii_digit)
                && process
                    .metadata()
                    .is_ok_and(|metadata| metadata.uid() == me)
        })
        .any(|process| {
            fs::read_dir(process.path().join("fd")).is_ok_and(|descriptors| {
                descriptors.flatten().any(|descriptor| {
                    fs::read_link(descriptor.path())
                        .is_ok_and(|target| paths.iter().any(|path| holds(&target, path)))
                })
            })
        })
}
