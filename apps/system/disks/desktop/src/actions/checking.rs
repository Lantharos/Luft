use super::{hold, mounting};
use crate::l10n::L10N;
use crate::udisks::{self, FILESYSTEM, no_options};
use luft_i18n::t;

/// Whether a filesystem that isn't mounted is undamaged.
pub async fn check(block: &str) -> Result<bool, String> {
    udisks::call(block, FILESYSTEM, "Check", &(no_options(),)).await
}

/// Does `work` on a filesystem while it isn't mounted.
pub async fn offline<T>(
    block: &str,
    work: impl Future<Output = Result<T, String>>,
) -> Result<T, String> {
    let mounted = mounting::release_all(&udisks::objects().await?, block).await?;
    let done = hold::during(&t!(L10N, "disks-hold-changing"), work).await;
    mounting::mount_again(&mounted).await;
    done
}
