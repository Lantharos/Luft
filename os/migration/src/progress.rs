use std::path::Path;
use std::time::Duration;

use anyhow::Result;
use sushi::ipc::control::{self, Command, Mode};

use super::{
    Stage,
    offline::{self, Action},
};

fn splash(command: Command) -> bool {
    control::send(&command, Duration::from_millis(250)).is_ok_and(|reply| reply == "ok")
}

/// Keeps the upgrade on the splash until the restart, or gives up the screen when it fails.
pub(super) fn show<T>(upgrade: impl FnOnce() -> Result<T>) -> Result<T> {
    splash(Command::Show(Mode::Upgrade));
    let result = upgrade();
    if result.is_err() {
        splash(Command::Show(Mode::Boot));
    }
    result
}

/// Says that a step without a length of its own is running.
pub(super) fn waiting() {
    splash(Command::Progress(None));
}

pub fn run(boot: &Path, action: Action, observer: impl FnMut(Stage) -> Result<()>) -> Result<()> {
    with_key(boot, action, &offline::credential()?, observer)
}

pub(super) fn with_key(
    boot: &Path,
    action: Action,
    recovery: &[u8],
    mut observer: impl FnMut(Stage) -> Result<()>,
) -> Result<()> {
    if matches!(action, Action::Authorize { .. }) {
        return offline::run(boot, action, recovery, observer);
    }
    let mut visible = splash(Command::Show(Mode::Upgrade));
    let mut last = None;
    let mut moving = 0;
    let mut clearing = 0;
    let result = offline::run(boot, action, recovery, |stage| {
        let (step, done, total) = match stage {
            Stage::Fingerprinting { done, total } => ("fingerprinting", done, total),
            Stage::Prepared {
                moving: copy,
                clearing: clear,
            } => {
                moving = copy;
                clearing = clear;
                ("prepared", 0, 1)
            }
            Stage::Checking { done, total } => ("checking", done, total * 3),
            Stage::Publishing { done, total } => ("publishing", total + done, total * 3),
            Stage::Verifying { done, total } => ("verifying", total * 2 + done, total * 3),
            Stage::Moving { done, total } => ("moving", done, total + clearing),
            Stage::Clearing { done, total } => ("clearing", moving + done, moving + total),
            Stage::BackupEntries => ("backup-entries", 1, 1),
            Stage::Backup => ("backup", 1, 1),
            Stage::PrimaryEntries => ("primary-entries", 1, 1),
        };
        let percent = (u128::from(done) * 100 / u128::from(total)).min(99) as u8;
        if last != Some((step, percent)) {
            println!("{step} {percent}");
            if visible && last.is_none_or(|(_, previous)| previous != percent) {
                visible = splash(Command::Progress(Some(percent)));
            }
            last = Some((step, percent));
        }
        observer(stage)
    });
    if visible {
        splash(if result.is_ok() {
            Command::Progress(None)
        } else {
            Command::Show(Mode::Boot)
        });
    }
    result?;
    println!("complete 100");
    Ok(())
}
