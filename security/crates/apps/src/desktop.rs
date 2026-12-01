use std::fs;
use std::path::{Path, PathBuf};

const APPLICATIONS: [&str; 2] = ["/usr/local/share/applications", "/usr/share/applications"];
const PROGRAMS: [&str; 4] = ["/usr/local/bin", "/usr/bin", "/usr/sbin", "/usr/libexec"];
const WRAPPERS: [&str; 2] = ["env", "luft-launch"];
const FLATPAK: &str = "flatpak";

/// The program the system's launcher for `app` runs, past wrappers that start it, or none for
/// an app that runs as a Flatpak.
pub fn program(app: &str) -> Option<PathBuf> {
    let entry = APPLICATIONS
        .iter()
        .map(|folder| Path::new(folder).join(format!("{app}.desktop")))
        .find_map(|file| fs::read_to_string(file).ok())?;
    resolve(key(&entry, "Exec")?)
}

/// The apps whose system launchers Start shows, by their app ID.
pub fn shown() -> Vec<String> {
    APPLICATIONS
        .iter()
        .flat_map(|folder| fs::read_dir(folder).into_iter().flatten().flatten())
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let app = name.strip_suffix(".desktop")?;
            let entry = fs::read_to_string(entry.path()).ok()?;
            let hidden = ["NoDisplay", "Hidden"]
                .iter()
                .any(|flag| key(&entry, flag) == Some("true"));
            (!hidden).then(|| app.to_owned())
        })
        .collect()
}

fn key<'a>(entry: &'a str, name: &str) -> Option<&'a str> {
    entry
        .lines()
        .take_while(|line| !line.starts_with("[Desktop Action"))
        .find_map(|line| line.strip_prefix(name)?.strip_prefix('='))
}

fn resolve(exec: &str) -> Option<PathBuf> {
    let program = exec
        .split_whitespace()
        .map(|word| word.trim_matches('"'))
        .find(|word| {
            !word.contains('=')
                && !WRAPPERS.contains(
                    &Path::new(word)
                        .file_name()
                        .and_then(|name| name.to_str())
                        .unwrap_or(word),
                )
        })?;
    if Path::new(program).file_name()? == FLATPAK {
        return None;
    }
    if program.starts_with('/') {
        return Some(PathBuf::from(program));
    }
    PROGRAMS
        .iter()
        .map(|folder| Path::new(folder).join(program))
        .find(|path| path.exists())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn looks_past_wrappers_and_flatpak() {
        assert_eq!(
            resolve("env GDK_BACKEND=x11 /usr/libexec/luft-launch /usr/lib/helium/helium %U"),
            Some(PathBuf::from("/usr/lib/helium/helium"))
        );
        assert_eq!(
            resolve("\"/opt/game/run\" %U"),
            Some(PathBuf::from("/opt/game/run"))
        );
        assert_eq!(resolve("/usr/bin/flatpak run org.example.Game"), None);
    }
}
