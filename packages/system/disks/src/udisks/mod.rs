pub mod health;
mod mounts;
pub mod room;
pub mod snapshot;
pub(crate) mod system;
pub mod volumes;

use std::collections::HashMap;
use std::time::Duration;

use luft_dbus::objects::{self, Object, Objects};
use luft_dbus::{error_name, failed};
use luft_i18n::t;
use tokio::time::timeout;
use zbus::wire::DynamicDeserialize;
use zbus::{DynamicType, OwnedObjectPath, Variant};

use crate::L10N;

pub const SERVICE: &str = "org.freedesktop.UDisks2";
pub const ROOT: &str = "/org/freedesktop/UDisks2";
pub const MANAGER: &str = "/org/freedesktop/UDisks2/Manager";

pub const BLOCK: &str = "org.freedesktop.UDisks2.Block";
pub const DRIVE: &str = "org.freedesktop.UDisks2.Drive";
pub const ATA: &str = "org.freedesktop.UDisks2.Drive.Ata";
pub const NVME: &str = "org.freedesktop.UDisks2.NVMe.Controller";
pub const PARTITION: &str = "org.freedesktop.UDisks2.Partition";
pub const TABLE: &str = "org.freedesktop.UDisks2.PartitionTable";
pub const FILESYSTEM: &str = "org.freedesktop.UDisks2.Filesystem";
pub const ENCRYPTED: &str = "org.freedesktop.UDisks2.Encrypted";
pub const SWAP: &str = "org.freedesktop.UDisks2.Swapspace";
pub const LOOP: &str = "org.freedesktop.UDisks2.Loop";
pub const JOB: &str = "org.freedesktop.UDisks2.Job";
const MANAGER_INTERFACE: &str = "org.freedesktop.UDisks2.Manager";

pub const CANCELLED: &str = "cancelled";
/// How long UDisks may take to notice a change.
const NOTICING: Duration = Duration::from_secs(5);
const BUSY: &str = "org.freedesktop.UDisks2.Error.DeviceBusy";
const DISMISSED: &str = "org.freedesktop.UDisks2.Error.NotAuthorizedDismissed";

pub type Options<'a> = HashMap<&'static str, Variant<'a>>;

pub async fn objects() -> Result<Objects, String> {
    Objects::fetch(luft_dbus::system().await?, SERVICE, ROOT).await
}

/// Waits until UDisks knows about a change that was just made. None when it never does.
pub async fn noticed<T>(ready: impl Fn(&Objects) -> Option<T>) -> Result<Option<T>, String> {
    let mut changes = objects::signals(luft_dbus::system().await?, SERVICE, ROOT).await?;
    let wait = async {
        loop {
            let found = ready(&objects().await?);
            if found.is_some() || !objects::settle(&mut changes).await {
                return Ok(found);
            }
        }
    };
    timeout(NOTICING, wait).await.unwrap_or(Ok(None))
}

/// Waits until UDisks sees that a partition holds what has this identifier.
pub async fn holds(block: &str, uuid: &str) -> Result<(), String> {
    noticed(|objects| {
        let found = objects.get(block, BLOCK)?.get::<String>("IdUUID")?;
        (found == uuid).then_some(())
    })
    .await
    .map(drop)
}

/// What an unlocked partition holds. While its encryption changes, cryptsetup
/// puts layers in between that UDisks can't see through, but the name of what
/// it holds still carries the partition's identifier.
pub fn cleartext<'a>(objects: &'a Objects, backing: &str) -> Option<Object<'a>> {
    let uuid = objects.get(backing, BLOCK)?.get::<String>("IdUUID")?;
    let link = format!(
        "/dev/disk/by-id/dm-uuid-CRYPT-LUKS2-{}-",
        uuid.replace('-', "")
    );
    objects.implementing(BLOCK).find(|block| {
        block.link("CryptoBackingDevice").as_deref() == Some(backing)
            || block
                .get::<Vec<Vec<u8>>>("Symlinks")
                .is_some_and(|links| links.iter().any(|name| name.starts_with(link.as_bytes())))
    })
}

pub async fn call<R>(
    path: &str,
    interface: &str,
    method: &str,
    body: &(impl serde::Serialize + DynamicType),
) -> Result<R, String>
where
    R: for<'a> DynamicDeserialize<'a>,
{
    let reply = luft_dbus::system()
        .await?
        .call_method(Some(SERVICE), path, Some(interface), method, body)
        .await
        .map_err(|error| explain(&error))?;
    reply.body().deserialize::<R>().map_err(failed)
}

pub async fn run(
    path: &str,
    interface: &str,
    method: &str,
    body: &(impl serde::Serialize + DynamicType),
) -> Result<(), String> {
    call::<()>(path, interface, method, body).await
}

pub async fn created(
    path: &str,
    interface: &str,
    method: &str,
    body: &(impl serde::Serialize + DynamicType),
) -> Result<String, String> {
    call::<OwnedObjectPath>(path, interface, method, body)
        .await
        .map(|path| path.to_string())
}

pub async fn manager<R>(
    method: &str,
    body: &(impl serde::Serialize + DynamicType),
) -> Result<R, String>
where
    R: for<'a> DynamicDeserialize<'a>,
{
    call(MANAGER, MANAGER_INTERFACE, method, body).await
}

pub fn no_options() -> Options<'static> {
    HashMap::new()
}

fn explain(error: &zbus::Error) -> String {
    match error_name(error).as_deref() {
        Some(DISMISSED) => CANCELLED.to_owned(),
        Some(BUSY) => t!(L10N, "luft-disks-in-use"),
        _ => luft_dbus::explain(error),
    }
}

pub fn bytes_text(bytes: Vec<u8>) -> String {
    let end = bytes
        .iter()
        .position(|byte| *byte == 0)
        .unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).into_owned()
}

pub fn text_bytes(text: &str) -> Vec<u8> {
    let mut bytes = text.as_bytes().to_vec();
    bytes.push(0);
    bytes
}
