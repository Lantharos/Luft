use luft_disks::{partitions, resize};
use luft_i18n::t;

use super::guard::Guard;
use super::{hold, mounting};
use crate::l10n::L10N;
use crate::udisks::{self, FILESYSTEM, no_options};

/// Does `work` on a filesystem while it isn't mounted.
async fn offline<T>(
    block: &str,
    work: impl Future<Output = Result<T, String>>,
) -> Result<T, String> {
    let mounted = mounting::release_all(&udisks::objects().await?, block).await?;
    let done = hold::during(&t!(L10N, "disks-hold-changing"), work).await;
    mounting::mount_again(&mounted).await;
    done
}

/// Whether the filesystem on a partition is undamaged.
pub async fn check(block: &str) -> Result<bool, String> {
    let options = (no_options(),);
    offline(block, udisks::call(block, FILESYSTEM, "Check", &options)).await
}

pub async fn repair(block: &str) -> Result<(), String> {
    offline(block, resize::repair(block)).await
}

pub async fn delete(block: &str) -> Result<(), String> {
    Guard::volume(block).await?.changeable()?;
    partitions::delete(block).await
}
