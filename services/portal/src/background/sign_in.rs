use std::path::Path;

use gio::glib::{self, KeyFile, KeyFileFlags};
use gio::prelude::*;

const GROUP: &str = "Desktop Entry";
const WRITTEN_BY_PORTAL: &str = "X-XDP-Autostart";
const FLATPAK: &str = "X-Flatpak";

/// The portal writes startup entries for everything in a sandbox as if it were a Flatpak. Apps
/// from Schelf start through Schelf's own sandbox, so their entries are put right as they appear.
pub fn follow() -> anyhow::Result<gio::FileMonitor> {
    let folder = glib::user_config_dir().join("autostart");
    std::fs::create_dir_all(&folder)?;
    let monitor = gio::File::for_path(&folder)
        .monitor_directory(gio::FileMonitorFlags::WATCH_MOVES, gio::Cancellable::NONE)?;
    monitor.connect_changed(|_, file, moved_to, event| {
        let written = match event {
            gio::FileMonitorEvent::ChangesDoneHint | gio::FileMonitorEvent::MovedIn => Some(file),
            gio::FileMonitorEvent::Renamed => moved_to,
            _ => None,
        };
        if let Some(path) = written.and_then(|file| file.path()) {
            check(&path);
        }
    });
    for entry in std::fs::read_dir(&folder)? {
        check(&entry?.path());
    }
    Ok(monitor)
}

fn check(path: &Path) {
    if path
        .extension()
        .is_none_or(|extension| extension != "desktop")
    {
        return;
    }
    if let Err(error) = put_right(path) {
        eprintln!("luft-portal: couldn't read {}: {error}", path.display());
    }
}

fn put_right(path: &Path) -> Result<(), glib::Error> {
    let entry = KeyFile::new();
    entry.load_from_file(
        path,
        KeyFileFlags::KEEP_COMMENTS | KeyFileFlags::KEEP_TRANSLATIONS,
    )?;
    let (Ok(app), Ok(written)) = (
        entry.string(GROUP, WRITTEN_BY_PORTAL),
        entry.string(GROUP, "Exec"),
    ) else {
        return Ok(());
    };
    if !entry.has_key(GROUP, FLATPAK)? {
        return Ok(());
    }
    let Some(launcher) = gio_unix::DesktopAppInfo::new(&format!("{app}.desktop"))
        .and_then(|launcher| launcher.string("Exec"))
    else {
        return Ok(());
    };
    let Some(command) = through_schelf(&app, &launcher, &written)? else {
        return Ok(());
    };
    entry.set_string(GROUP, "Exec", &command);
    entry.remove_key(GROUP, FLATPAK)?;
    entry.save_to_file(path)
}

fn through_schelf(app: &str, launcher: &str, written: &str) -> Result<Option<String>, glib::Error> {
    let launcher = glib::shell_parse_argv(launcher)?;
    let in_schelf = matches!(&launcher[..], [_, flag, id, ..] if flag == "--sandbox" && id == app);
    if !in_schelf {
        return Ok(None);
    }
    let arguments = glib::shell_parse_argv(written)?
        .into_iter()
        .skip_while(|word| word != app)
        .skip(1);
    Ok(Some(
        launcher
            .into_iter()
            .filter(|word| !placeholder(&word.to_string_lossy()))
            .chain(arguments)
            .map(|word| quoted(&word.to_string_lossy()))
            .collect::<Vec<_>>()
            .join(" "),
    ))
}

fn placeholder(word: &str) -> bool {
    word.starts_with("@@") || (word.len() == 2 && word.starts_with('%'))
}

fn quoted(word: &str) -> String {
    let plain = |letter: char| letter.is_alphanumeric() || "-_./:=@%+,".contains(letter);
    if !word.is_empty() && word.chars().all(plain) {
        return word.to_owned();
    }
    let mut quoted = String::from('"');
    for letter in word.chars() {
        if "\"`$\\".contains(letter) {
            quoted.push('\\');
        }
        quoted.push(letter);
    }
    quoted + "\""
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: &str = "com.example.Radio";
    const LAUNCHER: &str =
        "\"/usr/lib/luft/apps/com.lantharos.schelf/sandbox\" --sandbox com.example.Radio @@u %U @@";

    #[test]
    fn an_app_from_schelf_starts_through_its_sandbox_with_what_it_asked_for() {
        let written =
            "flatpak run --command=/app/radio com.example.Radio --background --station Jazz & more";
        assert_eq!(
            through_schelf(APP, LAUNCHER, written).unwrap().as_deref(),
            Some(
                "/usr/lib/luft/apps/com.lantharos.schelf/sandbox --sandbox com.example.Radio --background --station Jazz \"&\" more"
            )
        );
    }

    #[test]
    fn a_flatpak_keeps_what_the_portal_wrote() {
        let launcher = "/usr/bin/flatpak run --command=radio com.example.Radio @@u %U @@";
        let written = "flatpak run --command=radio com.example.Radio --background";
        assert_eq!(through_schelf(APP, launcher, written).unwrap(), None);
    }
}
