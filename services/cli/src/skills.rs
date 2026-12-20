use std::fs;
use std::os::unix::fs::symlink;
use std::path::Path;

use clap::Subcommand;
use serde_json::json;

use crate::failure::{Failure, Outcome};
use crate::output::{Output, table};

const SKILLS: &str = "/usr/share/luft/skills";

#[derive(Subcommand)]
pub enum Action {
    /// List skills and whether they are linked in ~/.agents/skills
    List,
    /// Make a skill available in ~/.agents/skills
    Enable { name: String },
    /// Remove the link created by Luft
    Disable { name: String },
}

pub fn run(action: Action, output: Output) -> Outcome {
    let home = std::env::home_dir().ok_or_else(|| Failure::unavailable("No home directory"))?;
    let user = home.join(".agents/skills");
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
        user.join(name)
            .read_link()
            .is_ok_and(|target| target == system.join(name))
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
    let link = user.join(name);
    let enable = matches!(action, Action::Enable { .. });
    if enable != enabled(name) {
        if enable {
            fs::create_dir_all(&user)?;
            symlink(system.join(name), link)?;
        } else {
            fs::remove_file(link)?;
        }
    }
    output.show(&json!({"name":name,"enabled":enable}), String::new)
}
