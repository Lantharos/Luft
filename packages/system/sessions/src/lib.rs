//! The desktops someone can sign in to, from the `wayland-sessions` entries
//! installed on the system.

mod command;
mod entry;

use std::collections::HashSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

use entry::DesktopEntry;

const DEFAULT_DATA_DIRS: &str = "/usr/local/share:/usr/share";
const SESSIONS_DIRECTORY: &str = "wayland-sessions";
const PREFERRED: &str = "luft";

#[derive(Clone, Debug, PartialEq)]
pub struct Session {
    pub id: String,
    pub name: String,
    /// The names for `XDG_CURRENT_DESKTOP`, with colons between them.
    pub desktop_names: String,
    exec: String,
}

impl Session {
    fn parse(id: &str, text: &str) -> Option<Self> {
        let entry = DesktopEntry::parse(text);
        if entry.is_true("Hidden") || entry.is_true("NoDisplay") {
            return None;
        }
        if entry
            .get("TryExec")
            .is_some_and(|program| !command::exists(program))
        {
            return None;
        }
        let exec = command::without_field_codes(entry.get("Exec")?);
        let desktop_names = entry
            .get("DesktopNames")
            .unwrap_or_default()
            .split(';')
            .filter(|name| !name.is_empty())
            .collect::<Vec<_>>()
            .join(":");
        Some(Self {
            id: id.to_owned(),
            name: entry.get("Name").unwrap_or(id).to_owned(),
            desktop_names: if desktop_names.is_empty() {
                id.to_owned()
            } else {
                desktop_names
            },
            exec,
        })
    }

    /// Luft's own session reads the person's profile by itself, others get it from a login shell.
    pub fn command(&self) -> String {
        if self.id == PREFERRED {
            return self.exec.clone();
        }
        let quoted = self.exec.replace('\'', r"'\''");
        format!("/bin/sh -l -c 'exec {quoted}'")
    }

    pub fn environment(&self) -> [String; 3] {
        [
            "XDG_SESSION_TYPE=wayland".to_owned(),
            format!("XDG_SESSION_DESKTOP={}", self.id),
            format!("XDG_CURRENT_DESKTOP={}", self.desktop_names),
        ]
    }
}

/// Every session installed. An entry in an earlier data folder replaces the
/// ones with the same name in later folders.
pub fn discover() -> Vec<Session> {
    let mut seen = HashSet::new();
    let mut sessions = Vec::new();
    for data_dir in data_dirs() {
        for (id, path) in desktop_files(&data_dir.join(SESSIONS_DIRECTORY)) {
            if seen.insert(id.clone()) {
                let text = fs::read_to_string(&path).unwrap_or_default();
                sessions.extend(Session::parse(&id, &text));
            }
        }
    }
    sessions
}

/// The session named `default`, otherwise Luft's, otherwise the first one.
pub fn preferred<'a>(sessions: &'a [Session], default: &str) -> Option<&'a Session> {
    [default, PREFERRED]
        .iter()
        .find_map(|id| sessions.iter().find(|session| session.id == *id))
        .or_else(|| sessions.first())
}

fn data_dirs() -> Vec<PathBuf> {
    let value = env::var_os("XDG_DATA_DIRS")
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| DEFAULT_DATA_DIRS.into());
    env::split_paths(&value)
        .filter(|path| !path.as_os_str().is_empty())
        .collect()
}

fn desktop_files(directory: &Path) -> Vec<(String, PathBuf)> {
    let Ok(entries) = fs::read_dir(directory) else {
        return Vec::new();
    };
    let mut files: Vec<_> = entries
        .filter_map(|entry| {
            let path = entry.ok()?.path();
            let id = path
                .file_name()?
                .to_str()?
                .strip_suffix(".desktop")?
                .to_owned();
            Some((id, path))
        })
        .collect();
    files.sort();
    files
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_desktop_entry_group() {
        let text = "\
# A session
[Desktop Entry]
Name[de]=Luft Sitzung
Name = Luft
Exec=/usr/bin/luft-session --wayland %U 100%%
DesktopNames=Luft;GNOME;
Type=Application

[Desktop Action Safe]
Name=Safe mode
Exec=/usr/bin/luft-session --safe
";
        let session = Session::parse("luft", text).unwrap();
        assert_eq!(session.name, "Luft");
        assert_eq!(session.command(), "/usr/bin/luft-session --wayland 100%");
        assert_eq!(session.desktop_names, "Luft:GNOME");
    }

    #[test]
    fn other_desktops_start_from_a_login_shell() {
        let text = "[Desktop Entry]\nName=Sway\nExec=sway --config '/etc/my sway'\n";
        assert_eq!(
            Session::parse("sway", text).unwrap().command(),
            r"/bin/sh -l -c 'exec sway --config '\''/etc/my sway'\'''"
        );
    }

    #[test]
    fn skips_entries_that_should_not_be_offered() {
        let hidden = "[Desktop Entry]\nName=Old\nExec=old\nHidden=true\n";
        let missing = "[Desktop Entry]\nName=Gone\nExec=gone\nTryExec=/nonexistent/gone\n";
        assert_eq!(Session::parse("old", hidden), None);
        assert_eq!(Session::parse("gone", missing), None);
    }
}
