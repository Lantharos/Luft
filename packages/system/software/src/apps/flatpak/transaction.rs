use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};

use luft_i18n::t;

use super::{Installation, app_id, command, is_installed, not_installed, query};
use crate::apps::operand::operand;
use crate::apps::startup;
use crate::l10n::L10N;
use crate::progress::Stage;
use crate::task::{Task, cancelled};

const VERBS: [(&str, Stage); 3] = [
    ("Installing", Stage::Installing),
    ("Updating", Stage::Installing),
    ("Uninstalling", Stage::Removing),
];

/// One half of installing or updating: fetching what it needs into the
/// installation's repository, which several can do at once, or putting what
/// was fetched in place.
#[derive(Clone, Copy)]
pub enum Step {
    Download,
    Deploy,
}

impl Step {
    pub(super) fn flag(self) -> &'static str {
        match self {
            Self::Download => "--no-deploy",
            Self::Deploy => "--no-pull",
        }
    }

    pub(super) fn stage(self) -> Option<Stage> {
        match self {
            Self::Download => Some(Stage::Downloading),
            Self::Deploy => None,
        }
    }
}

pub fn install(
    installation: Installation,
    remote: &str,
    reference: &str,
    step: Step,
    task: Task,
) -> Result<(), String> {
    let (remote, reference) = (operand(remote)?, operand(reference)?);
    run_as(
        command(installation).args([
            "install",
            "-y",
            "--or-update",
            step.flag(),
            "--",
            remote,
            reference,
        ]),
        step.stage(),
        task,
    )
}

pub fn install_ref(installation: Installation, file: &Path, task: Task) -> Result<(), String> {
    run(
        command(installation)
            .args(["install", "-y", "--from", "--"])
            .arg(file),
        task,
    )
}

/// Installs an app from a `.flatpak` bundle file, along with the runtime it
/// needs from the remotes already added.
pub fn install_bundle(installation: Installation, file: &Path, task: Task) -> Result<(), String> {
    run(
        command(installation)
            .args(["install", "-y", "--or-update", "--bundle", "--"])
            .arg(file),
        task,
    )
}

/// Updates `references`, in one go or in `step`s.
pub fn update(
    installation: Installation,
    references: &[&str],
    step: Option<Step>,
    task: Task,
) -> Result<(), String> {
    let references = references
        .iter()
        .map(|reference| operand(reference))
        .collect::<Result<Vec<_>, _>>()?;
    run_as(
        command(installation)
            .args(["update", "-y"])
            .args(step.map(Step::flag))
            .arg("--")
            .args(references),
        step.and_then(Step::stage),
        task,
    )
}

pub fn uninstall(installation: Installation, reference: &str, task: Task) -> Result<(), String> {
    run(
        command(installation).args(["uninstall", "-y", "--", operand(reference)?]),
        task,
    )?;
    let id = app_id(reference);
    if is_installed(id) {
        return Ok(());
    }
    startup::forget(&format!("{id}.desktop")).map_err(|error| error.to_string())
}

pub fn add_remote(installation: Installation, name: &str, file: &Path) -> Result<(), String> {
    let file = file.to_string_lossy();
    query(
        installation,
        &[
            "remote-add",
            "--if-not-exists",
            "--from",
            "--",
            operand(name)?,
            &file,
        ],
    )
    .map(|_| ())
}

fn run(command: &mut Command, task: Task) -> Result<(), String> {
    run_as(command, None, task)
}

/// Runs `command`, reporting its progress as `stage` when it's given instead of
/// the stage Flatpak names.
pub(super) fn run_as(
    command: &mut Command,
    stage: Option<Stage>,
    task: Task,
) -> Result<(), String> {
    let mut child = command
        .env("LC_ALL", "C.UTF-8")
        .env_remove("LANGUAGE")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|_| not_installed())?;
    let pid = child.id() as libc::pid_t;
    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| t!(L10N, "software-flatpak-not-started"))?;
    let mut stderr = child
        .stderr
        .take()
        .ok_or_else(|| t!(L10N, "software-flatpak-not-started"))?;
    let errors = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = stderr.read_to_string(&mut text);
        text
    });
    task.progress(Stage::Preparing, None);
    let finished = task.cancel.while_running(
        move || unsafe {
            libc::kill(pid, libc::SIGTERM);
        },
        || {
            follow(&mut stdout, stage, task);
            child.wait()
        },
    );
    let errors = errors.join().unwrap_or_default();
    match finished {
        None => {
            let _ = child.kill();
            let _ = child.wait();
            Err(cancelled())
        }
        Some(Ok(status)) if status.success() => Ok(()),
        Some(_) if task.cancel.is_cancelled() => Err(cancelled()),
        Some(_) => Err(friendly(&errors)),
    }
}

fn follow(stdout: &mut impl Read, stage: Option<Stage>, task: Task) {
    let mut buffer = [0u8; 4096];
    let mut line = Vec::new();
    while let Ok(read) = stdout.read(&mut buffer) {
        if read == 0 {
            break;
        }
        for &byte in &buffer[..read] {
            if byte == b'\n' || byte == b'\r' {
                if let Some((named, fraction)) = progress(&String::from_utf8_lossy(&line)) {
                    task.progress(stage.unwrap_or(named), fraction);
                }
                line.clear();
            } else {
                line.push(byte);
            }
        }
    }
}

fn progress(line: &str) -> Option<(Stage, Option<f32>)> {
    let line = line.trim();
    let (verb, stage) = VERBS.into_iter().find(|(verb, _)| line.starts_with(verb))?;
    let rest = &line[verb.len()..];
    let (step, steps) = rest
        .split_whitespace()
        .next()
        .map(|word| word.trim_end_matches('…'))
        .and_then(|word| word.split_once('/'))
        .and_then(|(step, steps)| Some((step.parse::<f32>().ok()?, steps.parse::<f32>().ok()?)))
        .unwrap_or((1.0, 1.0));
    let percent = rest
        .split_whitespace()
        .find_map(|word| word.strip_suffix('%')?.parse::<f32>().ok());
    Some((
        stage,
        percent.map(|percent| ((step - 1.0) + percent / 100.0) / steps.max(1.0)),
    ))
}

pub(super) fn friendly(stderr: &str) -> String {
    let message = stderr
        .lines()
        .rev()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(|line| line.strip_prefix("error:").unwrap_or(line).trim())
        .unwrap_or_default();
    let lowered = message.to_lowercase();
    if lowered.contains("could not resolve")
        || lowered.contains("unable to connect")
        || lowered.contains("timeout")
    {
        t!(L10N, "software-flatpak-unreachable")
    } else if lowered.contains("not authorized") || lowered.contains("authentication") {
        t!(L10N, "software-flatpak-refused")
    } else if lowered.contains("no remote refs found") || lowered.contains("nothing matches") {
        t!(L10N, "software-flatpak-not-offered")
    } else if lowered.contains("not enough space") || lowered.contains("no space left") {
        t!(L10N, "software-no-space")
    } else if message.is_empty() {
        t!(L10N, "software-failed")
    } else {
        message.to_owned()
    }
}
