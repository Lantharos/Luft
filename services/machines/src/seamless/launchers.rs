//! A seamless machine's apps in the desktop's app launcher: a desktop entry
//! and icon for each, named the way the helper names their windows, so the
//! desktop shows those windows as the apps. Opening one wakes the machine.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;
use base64::Engine;
use luft_machines::seamless::app_id;
use luft_machines::types::App;

use crate::config::write_atomically;

const ICON_SIZE: &str = "64x64";
const FALLBACK_ICON: &str = "com.lantharos.Terrarium";
const HELPER: &str = "/usr/libexec/luft-seamless";
const MAX_ICON_BYTES: usize = 256 * 1024;
const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

pub struct Launchers {
    entries: PathBuf,
    icons: PathBuf,
}

/// Whether an app is one people open, rather than a manual, a web link or
/// an uninstaller the Start menu also lists.
fn openable(app: &App) -> bool {
    if app.id.is_empty() || app.id.chars().any(char::is_control) {
        return false;
    }
    let id = app.id.to_lowercase();
    (id.contains('!') || id.ends_with(".exe") || !id.contains(['\\', '/', ':']))
        && !id.contains("uninst")
}

/// One argument of an entry's command, quoted the way desktop entries want.
fn argument(text: &str) -> String {
    let mut quoted = String::from("\"");
    for character in text.chars() {
        match character {
            c if c.is_control() => {}
            '"' | '`' | '$' => {
                quoted.push_str("\\\\");
                quoted.push(character);
            }
            '\\' => quoted.push_str("\\\\\\\\"),
            '%' => quoted.push_str("%%"),
            other => quoted.push(other),
        }
    }
    quoted.push('"');
    quoted
}

fn line(text: &str) -> String {
    text.replace(['\n', '\r'], " ")
}

impl Launchers {
    pub fn new(data_home: &Path) -> Self {
        Self {
            entries: data_home.join("applications"),
            icons: data_home.join("icons/hicolor").join(ICON_SIZE).join("apps"),
        }
    }

    fn mine(&self, folder: &Path, machine: &str) -> Vec<PathBuf> {
        let prefix = app_id(machine, None);
        let Ok(entries) = fs::read_dir(folder) else {
            return Vec::new();
        };
        entries
            .filter_map(|entry| Some(entry.ok()?.path()))
            .filter(|path| {
                let name = path.file_name().unwrap_or_default().to_string_lossy();
                name.starts_with(&format!("{prefix}."))
            })
            .collect()
    }

    fn write(&self, id: &str, name: &str, icon: &str, command: &str, hidden: bool) -> Result<()> {
        let mut entry = format!(
            "[Desktop Entry]\nType=Application\nName={}\nIcon={icon}\nExec={command}\n",
            line(name)
        );
        if hidden {
            entry.push_str("NoDisplay=true\n");
        }
        write_atomically(
            &self.entries.join(format!("{id}.desktop")),
            entry.as_bytes(),
        )
    }

    /// Writes an entry for each app the machine lists and removes the ones
    /// for apps it no longer has.
    pub fn refresh(&self, machine: &str, name: &str, apps: &[App]) -> Result<()> {
        fs::create_dir_all(&self.entries)?;
        fs::create_dir_all(&self.icons)?;
        let stale: Vec<PathBuf> = self
            .mine(&self.entries, machine)
            .into_iter()
            .chain(self.mine(&self.icons, machine))
            .collect();
        let mut written = Vec::new();
        self.write(
            &app_id(machine, None),
            name,
            FALLBACK_ICON,
            &format!("luft machines start {machine}"),
            true,
        )?;
        written.push(
            self.entries
                .join(format!("{}.desktop", app_id(machine, None))),
        );
        for app in apps.iter().filter(|app| openable(app)) {
            let id = app_id(machine, Some(&app.id));
            let picture = if app.icon.len() <= MAX_ICON_BYTES * 4 / 3 + 4 {
                base64::engine::general_purpose::STANDARD
                    .decode(&app.icon)
                    .ok()
                    .filter(|bytes| {
                        bytes.len() <= MAX_ICON_BYTES && bytes.starts_with(PNG_SIGNATURE)
                    })
                    .unwrap_or_default()
            } else {
                Vec::new()
            };
            let icon = if picture.is_empty() {
                FALLBACK_ICON.to_owned()
            } else {
                let path = self.icons.join(format!("{id}.png"));
                write_atomically(&path, &picture)?;
                written.push(path);
                id.clone()
            };
            self.write(
                &id,
                &app.name,
                &icon,
                &format!("{HELPER} launch {machine} {}", argument(&app.id)),
                false,
            )?;
            written.push(self.entries.join(format!("{id}.desktop")));
        }
        for path in stale.iter().filter(|path| !written.contains(path)) {
            let _ = fs::remove_file(path);
        }
        Ok(())
    }

    pub fn remove(&self, machine: &str) {
        let main = self
            .entries
            .join(format!("{}.desktop", app_id(machine, None)));
        for path in self
            .mine(&self.entries, machine)
            .into_iter()
            .chain(self.mine(&self.icons, machine))
            .chain([main])
        {
            let _ = fs::remove_file(path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(id: &str) -> App {
        App {
            id: id.to_owned(),
            name: "Notepad".to_owned(),
            icon: String::new(),
        }
    }

    #[test]
    fn commands_keep_backslashes_quotes_and_percent_signs() {
        assert_eq!(
            argument(r#"{1AC14E77}\notepad.exe "100%""#),
            r#""{1AC14E77}\\\\notepad.exe \\"100%%\\"""#
        );
    }

    #[test]
    fn only_apps_people_open_get_entries() {
        assert!(openable(&app("Microsoft.WindowsNotepad_8wekyb3d8bbwe!App")));
        assert!(openable(&app("Microsoft.Windows.Explorer")));
        assert!(openable(&app(
            r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\mspaint.exe"
        )));
        assert!(!openable(&app(
            r"{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}\Tool\help.chm"
        )));
        assert!(!openable(&app("https://example.com/")));
        assert!(!openable(&app(r"C:\Program Files\App\uninstall.exe")));
    }

    #[test]
    fn refreshing_writes_entries_and_drops_apps_that_went() {
        let home = tempfile::tempdir().unwrap();
        let launchers = Launchers::new(home.path());
        let notepad = App {
            icon: base64::engine::general_purpose::STANDARD.encode(b"\x89PNG\r\n\x1a\n"),
            ..app("Microsoft.WindowsNotepad_8wekyb3d8bbwe!App")
        };
        let paint = app(r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\mspaint.exe");
        launchers
            .refresh("m1", "Windows", &[notepad.clone(), paint])
            .unwrap();
        let entries = || {
            fs::read_dir(home.path().join("applications"))
                .unwrap()
                .count()
        };
        assert_eq!(entries(), 3);
        let notepad_id = app_id("m1", Some(&notepad.id));
        let entry = fs::read_to_string(
            home.path()
                .join(format!("applications/{notepad_id}.desktop")),
        )
        .unwrap();
        assert!(entry.contains(&format!("Icon={notepad_id}\n")));
        assert!(entry.contains(&format!(
            "Exec={HELPER} launch m1 \"Microsoft.WindowsNotepad_8wekyb3d8bbwe!App\"\n"
        )));
        launchers.refresh("m1", "Windows", &[notepad]).unwrap();
        assert_eq!(entries(), 2);
        launchers.remove("m1");
        assert_eq!(entries(), 0);
    }
}
