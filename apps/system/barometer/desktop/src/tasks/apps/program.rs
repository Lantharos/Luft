use std::collections::HashMap;
use std::fs;

use super::scopes::parent;
use crate::tasks::process::{Stat, display_name};

const SHELLS: [&str; 6] = ["bash", "dash", "fish", "ksh", "sh", "zsh"];
const CONTAINER_MONITOR: &str = "conmon";
const SCOPE_STARTER: &str = "systemd-run";

struct Command {
    program: String,
    arguments: Vec<String>,
}

enum Shell<'a> {
    Script(&'a str),
    Line,
    Typing,
}

impl Command {
    fn of(pid: u32) -> Option<Self> {
        let stat = Stat::parse(&fs::read(format!("/proc/{pid}/stat")).ok()?)?;
        let line = fs::read(format!("/proc/{pid}/cmdline")).ok()?;
        Some(Self {
            program: display_name(&stat.name, &line),
            arguments: line
                .split(|byte| *byte == 0)
                .map(|argument| String::from_utf8_lossy(argument).into_owned())
                .collect(),
        })
    }

    /// Whether systemd is still setting it up, before what it was asked to run takes over.
    fn starting(&self) -> bool {
        self.program.starts_with('(') || self.program == SCOPE_STARTER
    }

    fn container(self) -> Option<String> {
        let mut arguments = self.arguments.into_iter();
        arguments
            .find(|argument| argument == "-n")
            .and_then(|_| arguments.next())
            .filter(|_| self.program == CONTAINER_MONITOR)
    }

    fn shell(&self) -> Option<Shell<'_>> {
        if !SHELLS.contains(&self.program.as_str()) {
            return None;
        }
        let mut arguments = self.arguments[1..].iter();
        while let Some(argument) = arguments.next() {
            match argument.strip_prefix('-') {
                Some(options) if !options.starts_with('-') && options.contains('c') => {
                    return Some(Shell::Line);
                }
                Some(options) if options.ends_with(['o', 'O']) => {
                    arguments.next();
                }
                Some(_) => {}
                None if argument.is_empty() => break,
                None => return argument.rsplit('/').next().map(Shell::Script),
            }
        }
        Some(Shell::Typing)
    }
}

/// What a group of processes was started for: a container by its name, a script or a program.
pub fn running(processes: &[u32]) -> Option<String> {
    let parents: HashMap<u32, Option<u32>> =
        processes.iter().map(|pid| (*pid, parent(*pid))).collect();
    let (mut pid, starter) = parents
        .iter()
        .filter(|(_, parent)| parent.is_none_or(|parent| !parents.contains_key(&parent)))
        .map(|(pid, parent)| (*pid, *parent))
        .min()?;
    let container = starter.and_then(Command::of).and_then(Command::container);
    if container.is_some() {
        return container;
    }
    loop {
        let command = Command::of(pid)?;
        let child = parents
            .iter()
            .filter(|(_, parent)| **parent == Some(pid))
            .map(|(child, _)| *child)
            .min();
        match (command.shell(), child) {
            (Some(Shell::Script(script)), _) => return Some(script.to_owned()),
            (Some(Shell::Line), Some(child)) => pid = child,
            _ if command.starting() => return None,
            _ => return Some(command.program),
        }
    }
}
