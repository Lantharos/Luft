use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};

use clap::Subcommand;
use serde_json::json;

use crate::failure::{Failure, Outcome};
use crate::output::{Output, table};

const SKILLS: &str = "/usr/share/luft/skills";
const READ_BY_AGENTS: [&str; 3] = [".agents/skills", ".claude/skills", ".gemini/config/skills"];

#[derive(Subcommand)]
pub enum Action {
    /// List skills and whether agents can find them
    List,
    /// Make a skill available to Claude, Codex, Antigravity and other agents
    Enable { name: String },
    /// Remove the links created by Luft
    Disable { name: String },
}

fn is_linked(link: &Path, skill: &Path) -> bool {
    link.read_link().is_ok_and(|target| target == skill)
}

fn enable(links: &[PathBuf], skill: &Path) -> Result<(), Failure> {
    if let Some(taken) = links
        .iter()
        .find(|link| link.symlink_metadata().is_ok() && !is_linked(link, skill))
    {
        return Err(Failure::failed(format!(
            "{} already exists",
            taken.display()
        )));
    }
    for link in links {
        if !is_linked(link, skill) {
            link.parent().map(fs::create_dir_all).transpose()?;
            symlink(skill, link)?;
        }
    }
    Ok(())
}

fn disable(links: &[PathBuf], skill: &Path) -> Result<(), Failure> {
    for link in links {
        if is_linked(link, skill) {
            fs::remove_file(link)?;
        }
    }
    Ok(())
}

pub fn run(action: Action, output: Output) -> Outcome {
    let home = std::env::home_dir().ok_or_else(|| Failure::unavailable("No home directory"))?;
    let folders = READ_BY_AGENTS.map(|folder| home.join(folder));
    let system = Path::new(SKILLS);
    let mut names = Vec::new();
    for entry in fs::read_dir(system)? {
        let entry = entry?;
        if entry.path().join("SKILL.md").is_file() {
            names.push(
                entry
                    .file_name()
                    .into_string()
                    .map_err(|_| Failure::failed("Invalid skill name"))?,
            );
        }
    }
    names.sort();
    let enabled = |name: &str| {
        folders
            .iter()
            .all(|folder| is_linked(&folder.join(name), &system.join(name)))
    };
    let name = match &action {
        Action::List => {
            let skills: Vec<_> = names
                .iter()
                .map(|name| json!({"name":name,"enabled":enabled(name)}))
                .collect();
            return output.show(&skills, || {
                table(names.iter().map(|name| {
                    (
                        name.as_str(),
                        if enabled(name) { "enabled" } else { "disabled" }.into(),
                    )
                }))
            });
        }
        Action::Enable { name } | Action::Disable { name } => name,
    };
    if !names.contains(name) {
        return Err(Failure::invalid(format!("Unknown skill {name}")));
    }
    let links = folders.map(|folder| folder.join(name));
    let skill = system.join(name);
    let enabling = matches!(action, Action::Enable { .. });
    if enabling {
        enable(&links, &skill)?;
    } else {
        disable(&links, &skill)?;
    }
    output.show(&json!({"name":name,"enabled":enabling}), String::new)
}
