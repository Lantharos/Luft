use std::process::{Command, Stdio};

use sushi::ask::menu::{Choice, DETAILS, MenuFile};
use sushi::system;

use super::{boot, refused};

const JOURNAL_LINES: &str = "200";
const UNIT_LINES: &str = "6";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Restart,
    Previous,
    Rescue,
}

impl Action {
    const ALL: [Self; 3] = [Self::Restart, Self::Previous, Self::Rescue];

    fn id(self) -> &'static str {
        match self {
            Self::Restart => "restart",
            Self::Previous => "previous",
            Self::Rescue => "rescue",
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Restart => "Restart",
            Self::Previous => "Start the previous version",
            Self::Rescue => "Start Rescue",
        }
    }

    pub fn from_id(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|action| action.id() == id)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Reason {
    Missing,
    Unopened,
    Damaged,
    Update,
    Locked,
    Drive,
    Unknown,
}

impl Reason {
    fn text(self) -> &'static str {
        match self {
            Self::Missing => "The system disk couldn't be found.",
            Self::Unopened => "The system disk couldn't be opened.",
            Self::Damaged => "A system file is damaged.",
            Self::Update => "An update didn't finish starting.",
            Self::Locked => "A drive couldn't be unlocked.",
            Self::Drive => "A drive couldn't be mounted.",
            Self::Unknown => "Part of the system didn't start.",
        }
    }
}

struct Unit {
    name: String,
    description: String,
}

pub struct Situation {
    reason: Option<Reason>,
    actions: Vec<Action>,
    details: Vec<String>,
}

fn output(program: &str, arguments: &[&str]) -> Vec<String> {
    Command::new(program)
        .args(arguments)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .map(|output| {
            String::from_utf8_lossy(&output.stdout)
                .lines()
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

fn failed_units() -> Vec<Unit> {
    let listed = [
        "list-units",
        "--state=failed",
        "--plain",
        "--no-legend",
        "--full",
        "--no-pager",
    ];
    output("systemctl", &listed)
        .iter()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            let name = fields.next()?.to_owned();
            let description = fields.skip(3).collect::<Vec<_>>().join(" ");
            Some(Unit { name, description })
        })
        .collect()
}

fn journal_errors() -> Vec<String> {
    let arguments = [
        "-b",
        "-q",
        "-r",
        "--no-pager",
        "--no-hostname",
        "-p",
        "err",
        "-o",
        "short-monotonic",
        "-n",
        JOURNAL_LINES,
    ];
    output("journalctl", &arguments)
}

fn system_name() -> String {
    system::name().unwrap_or_else(|| "This computer".to_owned())
}

fn reason(
    units: &[Unit],
    refused: &[String],
    journal: &[String],
    in_initrd: bool,
) -> Option<Reason> {
    let failed = |test: fn(&str) -> bool| units.iter().any(|unit| test(&unit.name));
    let timed_out = journal
        .iter()
        .any(|line| line.contains("Timed out waiting for device"));
    let found = if !refused.is_empty() || failed(|name| name == "bootc-root-setup.service") {
        Some(Reason::Damaged)
    } else if timed_out {
        Some(if in_initrd {
            Reason::Missing
        } else {
            Reason::Drive
        })
    } else if failed(|name| name.starts_with("sysroot") || name.starts_with("initrd-root")) {
        Some(Reason::Unopened)
    } else if failed(|name| name.starts_with("systemd-cryptsetup@")) {
        Some(Reason::Locked)
    } else if failed(|name| {
        name.ends_with(".mount") || name.starts_with("systemd-fsck") || name == "local-fs.target"
    }) {
        Some(Reason::Drive)
    } else if !units.is_empty() {
        Some(Reason::Unknown)
    } else {
        None
    };
    match found {
        Some(Reason::Missing | Reason::Damaged) => found,
        _ if boot::on_trial() => Some(Reason::Update),
        _ => found,
    }
}

fn details(units: &[Unit], refused: &[String], journal: &[String]) -> Vec<String> {
    let mut details = Vec::new();
    if !refused.is_empty() {
        details.push("These system files don't match the version that started:".to_owned());
        details.extend(refused.iter().map(|message| format!("    {message}")));
        details.push(String::new());
    }
    if !units.is_empty() {
        details.push("These parts of the system didn't start:".to_owned());
        for unit in units {
            details.push(format!("{} ({})", unit.description, unit.name));
            let log = [
                "-b",
                "-q",
                "--no-pager",
                "-o",
                "cat",
                "-n",
                UNIT_LINES,
                "-u",
                &unit.name,
            ];
            details.extend(
                output("journalctl", &log)
                    .into_iter()
                    .map(|line| format!("    {line}")),
            );
        }
    }
    if !journal.is_empty() {
        if !details.is_empty() {
            details.push(String::new());
        }
        details.push("Errors since the computer started, newest first:".to_owned());
        details.extend(journal.iter().cloned());
    }
    details
}

impl Situation {
    pub fn read(in_initrd: bool) -> Self {
        let units = failed_units();
        let refused = refused::system_files();
        let journal = journal_errors();
        let reason = reason(&units, &refused, &journal, in_initrd);
        let mut actions = vec![Action::Restart];
        if boot::previous_version().is_some() {
            let at = usize::from(reason != Some(Reason::Update));
            actions.insert(at, Action::Previous);
        }
        if boot::rescue().is_some() {
            actions.push(Action::Rescue);
        }
        Self {
            reason,
            actions,
            details: details(&units, &refused, &journal),
        }
    }

    pub fn menu(self) -> MenuFile {
        let mut choices: Vec<Choice> = self
            .actions
            .iter()
            .map(|action| Choice {
                id: action.id().to_owned(),
                label: action.label().to_owned(),
            })
            .collect();
        if !self.details.is_empty() {
            let at = choices.len() - usize::from(self.actions.contains(&Action::Rescue));
            choices.insert(
                at,
                Choice {
                    id: DETAILS.to_owned(),
                    label: "Show details".to_owned(),
                },
            );
        }
        MenuFile {
            title: format!("{} couldn't start", system_name()),
            reason: self.reason.map(|reason| reason.text().to_owned()),
            choices,
            details: self.details,
        }
    }
}
