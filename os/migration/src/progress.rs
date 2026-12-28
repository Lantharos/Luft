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

/// What the upgrade does one after the other, each with a progress of its own.
#[derive(Clone, Copy, PartialEq)]
pub(super) enum Step {
    Encrypt,
    Read,
    Move,
    Install,
    Check,
    ChangeKey,
    MoveHomes,
}

/// Counts the steps on the splash. A drive that's encrypted already skips the first one.
#[derive(Clone, Copy)]
pub(super) struct Steps {
    pub encrypts: bool,
}

impl Steps {
    pub fn start(self, step: Step) {
        let skipped = u8::from(!self.encrypts);
        splash(Command::Step {
            number: step as u8 + 1 - skipped,
            of: Step::MoveHomes as u8 + 1 - skipped,
        });
    }
}

fn step(stage: &Stage) -> Step {
    match stage {
        Stage::Fingerprinting { .. } => Step::Read,
        Stage::Checking { .. } | Stage::Publishing { .. } | Stage::Verifying { .. } => {
            Step::Install
        }
        _ => Step::Move,
    }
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
    with_key(boot, action, &offline::credential()?, None, observer)
}

pub(super) fn with_key(
    boot: &Path,
    action: Action,
    recovery: &[u8],
    steps: Option<Steps>,
    mut observer: impl FnMut(Stage) -> Result<()>,
) -> Result<()> {
    if matches!(action, Action::Authorize { .. }) {
        return offline::run(boot, action, recovery, observer);
    }
    let mut visible = splash(Command::Show(Mode::Upgrade));
    let mut started = None;
    if let Some(steps) = steps.filter(|steps| steps.encrypts)
        && matches!(action, Action::Begin { .. })
    {
        steps.start(Step::Encrypt);
    }
    let mut last = None;
    let mut moving = 0;
    let mut clearing = 0;
    let result = offline::run(boot, action, recovery, |stage| {
        let next = step(&stage);
        if let Some(steps) = steps.filter(|_| started != Some(next)) {
            steps.start(next);
            started = Some(next);
        }
        let (name, done, total) = match stage {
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
        if last != Some((name, percent)) {
            println!("{name} {percent}");
            if visible && last.is_none_or(|(_, previous)| previous != percent) {
                visible = splash(Command::Progress(Some(percent)));
            }
            last = Some((name, percent));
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
