use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use luft_i18n::t;
use serde::Serialize;

use super::{AppFolder, inspect};
use crate::apps::appimage::icon_path;
use crate::apps::desktop::DesktopEntry;
use crate::apps::{menu, startup};
use crate::l10n::L10N;
use crate::progress::Stage;
use crate::task::Task;

const VERSION: &str = "X-Luft-Version";
const SIZE: &str = "X-Luft-Size";
const GENERATED: &str = "programs.";
const COPIED_KEYS: [&str; 4] = ["GenericName", "Categories", "MimeType", "Keywords"];
const ESCAPED: [char; 4] = ['\\', '"', '`', '$'];

/// An app installed from a folder.
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Installed {
    pub id: String,
    pub name: String,
    pub summary: Option<String>,
    pub version: Option<String>,
    /// The folder it lives in.
    pub path: PathBuf,
    pub program: PathBuf,
    pub icon: Option<PathBuf>,
    pub desktop: PathBuf,
    pub size: u64,
}

/// Where apps installed from folders live, each in a folder named after its id.
pub fn place() -> PathBuf {
    dirs::data_dir().unwrap_or_default().join("luft/programs")
}

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn read(desktop: &Path) -> Option<Installed> {
    let entry = DesktopEntry::read(desktop)?;
    let id = desktop.file_stem()?.to_string_lossy().into_owned();
    let path = place().join(&id);
    let program = PathBuf::from(entry.get("TryExec")?);
    if !program.starts_with(&path) || !program.exists() {
        return None;
    }
    Some(Installed {
        name: entry.get("Name").unwrap_or(&id).to_owned(),
        summary: entry.get("Comment").map(str::to_owned),
        version: entry.get(VERSION).map(str::to_owned),
        icon: entry.get("Icon").and_then(icon_path),
        size: entry
            .get(SIZE)
            .and_then(|size| size.parse().ok())
            .unwrap_or(0),
        desktop: desktop.to_path_buf(),
        program,
        path,
        id,
    })
}

pub fn list() -> Vec<Installed> {
    let Ok(entries) = fs::read_dir(menu::applications()) else {
        return Vec::new();
    };
    let mut apps: Vec<Installed> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "desktop")
        })
        .filter_map(|path| read(&path))
        .collect();
    apps.sort_by_cached_key(|app| app.name.to_lowercase());
    apps
}

pub fn find(id: &str) -> Result<Installed, String> {
    read(&menu::applications().join(format!("{id}.desktop")))
        .ok_or_else(|| t!(L10N, "software-app-gone"))
}

/// Whether the id is free for an app from a folder, or already one's.
fn free(id: &str) -> bool {
    let desktop = menu::applications().join(format!("{id}.desktop"));
    (!desktop.exists() || read(&desktop).is_some()) && !menu::taken_elsewhere(id)
}

fn id_for(app: &AppFolder) -> Result<String, String> {
    let slug = menu::slug(&app.name);
    [slug.clone(), format!("{GENERATED}{slug}")]
        .into_iter()
        .find(|id| free(id))
        .ok_or_else(|| t!(L10N, "software-name-taken"))
}

/// Installs the app in the folder, which moves into [`place`], in place of an earlier copy.
pub fn install(source: &Path, task: Task) -> Result<Installed, String> {
    task.progress(Stage::Preparing, None);
    let app = inspect(source).ok_or_else(|| t!(L10N, "software-folder-no-app"))?;
    let id = id_for(&app)?;
    let destination = place().join(&id);
    let program = destination.join(app.program.strip_prefix(source).map_err(failed)?);
    task.progress(Stage::Installing, None);
    if source != destination {
        replace(source, &destination)?;
    }
    runnable(&program)?;
    integrate(&id, &app, &program, super::size(&destination))?;
    find(&id)
}

fn replace(source: &Path, destination: &Path) -> Result<(), String> {
    let mut earlier = destination.as_os_str().to_owned();
    earlier.push(".earlier");
    let earlier = PathBuf::from(earlier);
    let _ = fs::remove_dir_all(&earlier);
    fs::create_dir_all(place()).map_err(failed)?;
    let replacing = destination.exists();
    if replacing {
        fs::rename(destination, &earlier).map_err(failed)?;
    }
    if let Err(error) = transfer(source, destination) {
        if replacing {
            let _ = fs::rename(&earlier, destination);
        }
        return Err(error);
    }
    if replacing {
        fs::remove_dir_all(&earlier).map_err(failed)?;
    }
    Ok(())
}

/// Moves the folder, or copies it over from another drive.
fn transfer(source: &Path, destination: &Path) -> Result<(), String> {
    match fs::rename(source, destination) {
        Err(error) if error.raw_os_error() == Some(libc::EXDEV) => {
            let copied = Command::new("cp")
                .args(["-a", "--reflink=auto", "--"])
                .arg(source)
                .arg(destination)
                .status()
                .map_err(failed)?;
            if !copied.success() {
                let _ = fs::remove_dir_all(destination);
                return Err(t!(
                    L10N,
                    "software-folder-not-copied",
                    path = source.display().to_string()
                ));
            }
            fs::remove_dir_all(source).map_err(failed)
        }
        moved => moved.map_err(failed),
    }
}

fn runnable(program: &Path) -> Result<(), String> {
    let mode = fs::metadata(program).map_err(failed)?.permissions().mode();
    if mode & 0o100 != 0 {
        return Ok(());
    }
    let readable = (mode & 0o444) >> 2;
    fs::set_permissions(program, fs::Permissions::from_mode(mode | readable)).map_err(failed)
}

fn integrate(id: &str, app: &AppFolder, program: &Path, size: u64) -> Result<(), String> {
    menu::remove_icons(id);
    if let Some(icon) = &app.icon {
        let folder = menu::icons().join(icon.size.folder()).join("apps");
        fs::create_dir_all(&folder).map_err(failed)?;
        fs::write(folder.join(format!("{id}.{}", icon.extension)), &icon.bytes).map_err(failed)?;
    }
    menu::refresh_icons();
    let applications = menu::applications();
    fs::create_dir_all(&applications).map_err(failed)?;
    let name = format!("{id}.desktop");
    fs::write(
        applications.join(&name),
        desktop_entry(id, app, program, size),
    )
    .map_err(failed)?;
    menu::refresh_menus(&applications);
    startup::refresh(&name).map_err(failed)
}

fn quoted(path: &Path) -> String {
    let mut quoted = String::from("\"");
    for character in path.to_string_lossy().chars() {
        if ESCAPED.contains(&character) {
            quoted.push_str("\\\\");
        } else if character == '%' {
            quoted.push('%');
        }
        quoted.push(character);
    }
    quoted.push('"');
    quoted
}

fn desktop_entry(id: &str, app: &AppFolder, program: &Path, size: u64) -> String {
    let mut lines = vec![
        "[Desktop Entry]".to_owned(),
        "Type=Application".to_owned(),
        format!("Name={}", app.name),
    ];
    lines.extend(
        app.summary
            .as_ref()
            .map(|summary| format!("Comment={summary}")),
    );
    lines.push(format!("TryExec={}", program.display()));
    let exec = format!("{} {}", quoted(program), app.arguments);
    lines.push(format!("Exec={}", exec.trim_end()));
    lines.extend(app.icon.as_ref().map(|_| format!("Icon={id}")));
    lines.push(format!("StartupWMClass={}", app.window_class));
    lines.push(format!("Terminal={}", !app.graphical));
    for key in COPIED_KEYS {
        lines.extend(app.entry(key).map(|value| format!("{key}={value}")));
    }
    lines.extend(
        app.version
            .as_ref()
            .map(|version| format!("{VERSION}={version}")),
    );
    lines.push(format!("{SIZE}={size}"));
    lines.join("\n") + "\n"
}

pub fn remove(id: &str) -> Result<(), String> {
    let app = find(id)?;
    fs::remove_dir_all(&app.path).map_err(failed)?;
    fs::remove_file(&app.desktop).map_err(failed)?;
    startup::forget(&format!("{id}.desktop")).map_err(failed)?;
    menu::remove_icons(id);
    menu::refresh_icons();
    menu::refresh_menus(&menu::applications());
    Ok(())
}
