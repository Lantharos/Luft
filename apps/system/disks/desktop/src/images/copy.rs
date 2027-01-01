use crate::l10n::L10N;
use luft_i18n::t;
use std::fs::File;
use std::path::PathBuf;
use std::slice;
use std::sync::atomic::AtomicBool;

use crate::actions::mounting;
use crate::copying::transfer::{Progress, transfer};
use crate::events::{Event, Events};
use serde::Serialize;

use crate::udisks::{self, BLOCK, no_options};

pub enum Direction {
    Create {
        source: File,
        output: File,
        destination: PathBuf,
        size: u64,
        /// What to mount again once it's saved.
        mounted: Vec<String>,
    },
    Restore {
        input: File,
        target: File,
        size: u64,
    },
}

impl Direction {
    pub fn reason(&self) -> String {
        match self {
            Self::Create { .. } => t!(L10N, "disks-hold-saving-image"),
            Self::Restore { .. } => t!(L10N, "disks-hold-writing-image"),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageProgress {
    block: String,
    restoring: bool,
    copied: u64,
    total: u64,
    rate: u64,
    finished: bool,
    error: Option<String>,
}

pub fn run(events: &Events, block: &str, direction: Direction, cancelled: &AtomicBool) {
    let restoring = matches!(direction, Direction::Restore { .. });
    let report = |copied: u64, total: u64, rate: u64, finished: bool, error: Option<String>| {
        events.emit(Event::Image(ImageProgress {
            block: block.to_owned(),
            restoring,
            copied,
            total,
            rate,
            finished,
            error,
        }));
    };
    let copy = |from: &File, to: &File, total: u64| {
        let underway = |Progress { copied, rate }| report(copied, total, rate, false, None);
        transfer(from, to, slice::from_ref(&(0..total)), cancelled, underway).map(|()| total)
    };
    let outcome = match direction {
        Direction::Create {
            source,
            output,
            destination,
            size,
            mounted,
        } => {
            let copied = copy(&source, &output, size);
            if copied.is_err() {
                let _ = std::fs::remove_file(&destination);
            }
            drop(source);
            luft_app::block_on(mounting::mount_again(&mounted));
            copied
        }
        Direction::Restore {
            input,
            target,
            size,
        } => {
            let copied = copy(&input, &target, size);
            let _ = luft_app::block_on(udisks::run(block, BLOCK, "Rescan", &(no_options(),)));
            copied
        }
    };
    match outcome {
        Ok(total) => report(total, total, 0, true, None),
        Err(error) => report(0, 0, 0, true, Some(error)),
    }
}
