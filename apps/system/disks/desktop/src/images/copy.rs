use std::fs::File;
use std::path::PathBuf;
use std::slice;

use luft_i18n::t;
use luft_trust::drives::Leave;
use serde::Serialize;
use specta::Type;

use super::Claim;
use crate::actions::{hold, mounting};
use crate::copying::transfer::{Progress, transfer};
use crate::l10n::L10N;
use crate::udisks::{self, BLOCK, no_options};

pub enum Direction {
    Create {
        source: File,
        output: File,
        destination: PathBuf,
        /// What to mount again once it's saved.
        mounted: Vec<String>,
    },
    Restore {
        input: File,
        target: File,
    },
}

/// How much of a disk image is saved, or written to a drive.
#[derive(Serialize, Type)]
pub struct ImageProgress {
    /// The drive or partition it's about.
    block: String,
    restoring: bool,
    copied: u64,
    total: u64,
    /// How many bytes are copied in a second.
    rate: u64,
    finished: bool,
}

/// A disk image that's ready to be saved or written.
pub struct Copying {
    block: String,
    direction: Direction,
    size: u64,
    _leave: Leave,
    claim: Claim,
}

impl Copying {
    pub(super) fn new(
        block: &str,
        direction: Direction,
        size: u64,
        leave: Leave,
        claim: Claim,
    ) -> Self {
        Self {
            block: block.to_owned(),
            direction,
            size,
            _leave: leave,
            claim,
        }
    }

    /// Copies all of it, and tells how far it is.
    pub async fn run(
        self,
        told: impl Fn(ImageProgress) + Clone + Send + 'static,
    ) -> Result<(), String> {
        let Self {
            block,
            direction,
            size,
            claim,
            _leave,
        } = self;
        let restoring = matches!(direction, Direction::Restore { .. });
        let report = {
            let block = block.clone();
            move |copied, rate, finished| {
                told(ImageProgress {
                    block: block.clone(),
                    restoring,
                    copied,
                    total: size,
                    rate,
                    finished,
                });
            }
        };
        let copy = async |from: File, to: File| {
            let (stopped, report) = (claim.stopped.clone(), report.clone());
            tokio::task::spawn_blocking(move || {
                let underway = |Progress { copied, rate }| report(copied, rate, false);
                transfer(&from, &to, slice::from_ref(&(0..size)), &stopped, underway)
            })
            .await
            .map_err(|error| error.to_string())
            .flatten()
        };
        match direction {
            Direction::Create {
                source,
                output,
                destination,
                mounted,
            } => {
                let work = async {
                    let copied = copy(source, output).await;
                    if copied.is_err() {
                        let _ = std::fs::remove_file(&destination);
                    }
                    mounting::mount_again(&mounted).await;
                    copied
                };
                hold::during(&t!(L10N, "disks-hold-saving-image"), work).await
            }
            Direction::Restore { input, target } => {
                let work = async {
                    let copied = copy(input, target).await;
                    let _ = udisks::run(&block, BLOCK, "Rescan", &(no_options(),)).await;
                    copied
                };
                hold::during(&t!(L10N, "disks-hold-writing-image"), work).await
            }
        }?;
        report(size, 0, true);
        Ok(())
    }
}
