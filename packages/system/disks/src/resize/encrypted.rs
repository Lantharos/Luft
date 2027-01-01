use luft_dbus::objects::Objects;
use luft_i18n::t;
use luft_trust::{Outcome, drives};

use super::{partition_size, prepared};
use crate::L10N;
use crate::udisks::{self, BLOCK, FILESYSTEM, PARTITION, bytes_text, no_options};

const FILL: u64 = 0;

/// An encrypted partition that's open.
struct Open {
    device: String,
    /// What it holds.
    inside: String,
    inside_size: u64,
}

impl Open {
    fn find(objects: &Objects, block: &str) -> Result<Self, String> {
        let inside = udisks::cleartext(objects, block)
            .ok_or_else(|| t!(L10N, "luft-disks-resize-locked"))?;
        Ok(Self {
            device: objects
                .get(block, BLOCK)
                .and_then(|block| block.get::<Vec<u8>>("Device"))
                .map(bytes_text)
                .ok_or_else(|| t!(L10N, "luft-disks-partition-gone"))?,
            inside_size: inside.get::<u64>("Size").unwrap_or_default(),
            inside: inside.path.to_owned(),
        })
    }
}

/// Whether `passphrase`, or a key this computer keeps when it's empty, opens an encrypted
/// partition. It's already as big as its partition, so making it that big changes nothing.
pub async fn opens(block: &str, passphrase: &str) -> Result<bool, String> {
    let open = Open::find(&udisks::objects().await?, block)?;
    let outcome = drives::resize(&open.device, FILL, passphrase).await?;
    Ok(matches!(outcome, Outcome::Done(())))
}

async fn resize_inside(open: &Open, size: u64, passphrase: &str) -> Result<(), String> {
    match drives::resize(&open.device, size, passphrase).await? {
        Outcome::Done(()) => Ok(()),
        Outcome::WrongKey(message) => Err(message),
    }
}

/// Resizes an encrypted partition that's open together with what it holds.
pub async fn resize(block: &str, size: u64, passphrase: &str) -> Result<(), String> {
    let objects = udisks::objects().await?;
    let current = partition_size(&objects, block)?;
    if size == current {
        return Ok(());
    }
    let open = Open::find(&objects, block)?;
    let has_filesystem = objects.get(&open.inside, FILESYSTEM).is_some();
    let partition = async || udisks::run(block, PARTITION, "Resize", &(size, no_options())).await;
    let filesystem = async |size: u64| {
        if !has_filesystem {
            return Ok(());
        }
        udisks::run(&open.inside, FILESYSTEM, "Resize", &(size, no_options())).await
    };
    let growing = size > current;
    prepared(&objects, &open.inside, growing, true, async {
        if growing {
            partition().await?;
            resize_inside(&open, FILL, passphrase).await?;
            return filesystem(FILL).await;
        }
        let kept = current - open.inside_size;
        let inside = size - kept;
        filesystem(inside).await?;
        resize_inside(&open, inside, passphrase).await?;
        partition().await
    })
    .await
}
