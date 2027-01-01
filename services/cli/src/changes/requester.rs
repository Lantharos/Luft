//! The program luft acts for: whatever started it, past any shells in between.

use std::path::Path;

const SHELLS: [&str; 9] = [
    "bash", "sh", "zsh", "fish", "dash", "env", "nohup", "timeout", "sudo",
];
const FURTHEST: usize = 8;

fn parent_of(pid: u32) -> Option<u32> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    stat.rsplit_once(") ")?.1.split(' ').nth(1)?.parse().ok()
}

fn program_of(pid: u32) -> Option<String> {
    name_of(&std::fs::read_link(format!("/proc/{pid}/exe")).ok()?)
}

/// What a program is called, such as `claude` for `claude/versions/2.1.358`.
fn name_of(program: &Path) -> Option<String> {
    program
        .iter()
        .rev()
        .filter_map(|part| part.to_str())
        .find(|part| *part != "versions" && !is_version(part))
        .map(str::to_owned)
}

fn is_version(name: &str) -> bool {
    name.contains('.')
        && name
            .chars()
            .all(|part| part == '.' || part.is_ascii_digit())
}

/// The first program above luft that isn't a shell, and its process id.
pub fn program() -> Option<(u32, String)> {
    let mut pid = std::process::id();
    for _ in 0..FURTHEST {
        pid = parent_of(pid).filter(|parent| *parent > 1)?;
        match program_of(pid) {
            Some(program) if !SHELLS.contains(&program.as_str()) => return Some((pid, program)),
            _ => {}
        }
    }
    None
}

pub fn name() -> String {
    program().map_or_else(|| "a terminal".to_owned(), |(_, program)| program)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_named_after_its_version_goes_by_its_folder() {
        let named = |path: &str| name_of(Path::new(path));
        assert_eq!(
            named("/home/u/.local/share/claude/versions/2.1.358").as_deref(),
            Some("claude")
        );
        assert_eq!(named("/usr/bin/python3.14").as_deref(), Some("python3.14"));
    }
}
