use std::fs::{self, File};
use std::io::{Read, Write};
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use luft_i18n::t;

use super::bundle::{self, Bundle};
use super::declaration::Declaration;
use super::library::{self, AppImage, IconSize};
use crate::apps::menu::{self, refresh_icons, refresh_menus, remove_icons, slug};
use crate::apps::{chromium, startup};
use crate::l10n::L10N;
use crate::progress::Stage;
use crate::task::{Task, cancelled};

const GENERATED_NAMESPACE: &str = "org.appimage";
const MAX_APP_ID: usize = 255;
const LUFT_NAMESPACE: &str = "com.lantharos.";
const CHUNK: usize = 1 << 20;
const MAIN_GROUP: &str = "[Desktop Entry]";
pub const SANDBOX: &str = "--sandbox";
pub const FILES: &str = "@@";
pub const URIS: &str = "@@u";
pub const CHROMIUM: &str = "X-Luft-Chromium";
pub const VERSION: &str = "X-AppImage-Version";
pub const WINDOW_CLASS: &str = "StartupWMClass";
const ACTION_GROUP: &str = "[Desktop Action ";
const AUTOSTART_ARGUMENTS: &str = "X-Sabine-Autostart-Arguments";
const LOCALIZED_KEYS: [&str; 4] = ["Name", "GenericName", "Comment", "Keywords"];
const MAIN_KEYS: [&str; 12] = [
    "Type",
    "Version",
    "Categories",
    "MimeType",
    "Actions",
    "Terminal",
    "NoDisplay",
    "StartupNotify",
    WINDOW_CLASS,
    "SingleMainWindow",
    "PrefersNonDefaultGPU",
    VERSION,
];

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Transfer {
    Move,
    Link,
}

pub struct Placement {
    pub id: String,
    pub path: PathBuf,
}

/// Where an AppImage goes and the id it gets. Only one a store vouches for may use an id of Luft's.
pub fn placement(source: &Path, bundle: &Bundle, vouched: Option<&str>) -> Placement {
    let name = bundle
        .entry
        .get("Name")
        .map(str::to_owned)
        .unwrap_or_else(|| {
            source
                .file_stem()
                .map(|stem| stem.to_string_lossy().into_owned())
                .unwrap_or_default()
        });
    let slug = slug(&name);
    let path = library::folder().join(format!("{slug}.AppImage"));
    let stem = source
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned());
    let id = [bundle.desktop_id.clone(), stem]
        .into_iter()
        .flatten()
        .find(|id| {
            (is_app_id(id) || vouched == Some(id.as_str())) && library::desktop_id_free(id, &path)
        })
        .unwrap_or_else(|| generated_id(&slug));
    Placement { id, path }
}

fn is_app_id(id: &str) -> bool {
    let Some((domain, rest)) = id.split_once('.') else {
        return false;
    };
    id.len() <= MAX_APP_ID
        && !id.starts_with(LUFT_NAMESPACE)
        && !domain.is_empty()
        && domain
            .chars()
            .all(|character| character.is_ascii_lowercase())
        && rest.split('.').all(is_id_element)
}

fn is_id_element(element: &str) -> bool {
    element
        .chars()
        .next()
        .is_some_and(|first| !first.is_ascii_digit())
        && element
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || "_-".contains(character))
}

fn generated_id(slug: &str) -> String {
    let element: String = slug
        .replace('-', "_")
        .chars()
        .take(MAX_APP_ID - GENERATED_NAMESPACE.len() - 2)
        .collect();
    let element = if element.starts_with(|first: char| first.is_ascii_digit()) {
        format!("_{element}")
    } else {
        element
    };
    format!("{GENERATED_NAMESPACE}.{element}")
}

/// An AppImage just installed, with what it declares about its sandbox.
pub struct Installed {
    pub app: AppImage,
    pub declaration: Option<Declaration>,
}

pub fn install(source: &Path, vouched: Option<&str>, task: Task) -> Result<Installed, String> {
    add(source, vouched, Transfer::Move, task)
}

pub fn install_link(source: &Path, task: Task) -> Result<Installed, String> {
    add(source, None, Transfer::Link, task)
}

fn add(
    source: &Path,
    vouched: Option<&str>,
    transfer: Transfer,
    task: Task,
) -> Result<Installed, String> {
    task.progress(Stage::Preparing, None);
    let bundle = bundle::read(source)?;
    let Placement { id, path } = placement(source, &bundle, vouched);
    claim(&id, &path)?;
    fs::create_dir_all(library::folder()).map_err(failed)?;
    if source != path {
        place(source, &path, transfer, task)?;
    }
    for earlier in library::list() {
        if earlier.path == path && earlier.id != id {
            fs::remove_file(&earlier.desktop).map_err(failed)?;
            startup::forget(&desktop_name(&earlier.id)).map_err(failed)?;
            remove_icons(&earlier.id);
            #[cfg(feature = "system")]
            forget_grants(&earlier.id)?;
        }
    }
    integrate(&id, &path, &bundle)?;
    Ok(Installed {
        app: library::find(&id)?,
        declaration: bundle.declaration,
    })
}

fn place(source: &Path, destination: &Path, transfer: Transfer, task: Task) -> Result<(), String> {
    let staging = destination.with_extension("AppImage.part");
    match transfer {
        Transfer::Link => symlink(source, &staging).map_err(failed)?,
        Transfer::Move => {
            if fs::rename(source, &staging).is_err() {
                copy(source, &staging, task)?;
                fs::remove_file(source).map_err(failed)?;
            }
            fs::set_permissions(&staging, fs::Permissions::from_mode(0o755)).map_err(failed)?;
        }
    }
    fs::rename(&staging, destination).map_err(failed)
}

pub fn copy(source: &Path, destination: &Path, task: Task) -> Result<(), String> {
    let mut input = File::open(source).map_err(failed)?;
    let total = input.metadata().map_err(failed)?.len().max(1);
    let mut output = File::create(destination).map_err(failed)?;
    let mut buffer = vec![0u8; CHUNK];
    let mut copied = 0u64;
    loop {
        if task.cancel.is_cancelled() {
            drop(output);
            let _ = fs::remove_file(destination);
            return Err(cancelled());
        }
        let read = input.read(&mut buffer).map_err(failed)?;
        if read == 0 {
            break;
        }
        output.write_all(&buffer[..read]).map_err(failed)?;
        copied += read as u64;
        task.progress(Stage::Installing, Some(copied as f32 / total as f32));
    }
    output.sync_all().map_err(failed)
}

fn claim(id: &str, executable: &Path) -> Result<(), String> {
    library::owns_entry(id, executable)
        .then_some(())
        .ok_or_else(|| t!(L10N, "software-name-taken"))
}

pub fn integrate(id: &str, executable: &Path, bundle: &Bundle) -> Result<(), String> {
    claim(id, executable)?;
    remove_icons(id);
    for icon in &bundle.icons {
        let folder = menu::icons().join(icon.size.folder()).join("apps");
        fs::create_dir_all(&folder).map_err(failed)?;
        fs::write(folder.join(format!("{id}.{}", icon.extension)), &icon.bytes).map_err(failed)?;
    }
    refresh_icons();
    let applications = menu::applications();
    fs::create_dir_all(&applications).map_err(failed)?;
    let icon = (!bundle.icons.is_empty()).then_some(id);
    let entry = desktop_entry(id, bundle, executable, icon);
    let name = desktop_name(id);
    fs::write(applications.join(&name), entry).map_err(failed)?;
    refresh_menus(&applications);
    startup::refresh(&name).map_err(failed)
}

fn desktop_name(id: &str) -> String {
    format!("{id}.desktop")
}

fn icon_fits(icon: &Path) -> bool {
    let folder = icon
        .parent()
        .and_then(Path::parent)
        .and_then(Path::file_name);
    let size = match icon.extension().and_then(|extension| extension.to_str()) {
        Some("svg") => Some(IconSize::Scalable),
        _ => fs::read(icon)
            .ok()
            .and_then(|bytes| IconSize::of_png(&bytes)),
    };
    size.is_some_and(|size| folder.is_some_and(|folder| *folder == *size.folder()))
}

pub fn repair() {
    for app in library::list() {
        if app.launcher.as_deref() == launcher()
            && app.icon.as_deref().is_some_and(icon_fits)
            && app.window_class.is_some()
        {
            continue;
        }
        if let Ok(bundle) = bundle::read(&app.path) {
            let _ = integrate(&app.id, &app.path, &bundle);
        }
    }
}

fn forwarded(argument: &str) -> String {
    match argument {
        "%f" | "%F" => format!("{FILES} {argument} {FILES}"),
        "%u" | "%U" => format!("{URIS} {argument} {FILES}"),
        _ => argument.to_owned(),
    }
}

/// The program in Luft's image that runs AppImages in their sandbox.
const LAUNCHER: &str = "/usr/lib/luft/apps/com.lantharos.schelf/sandbox";

/// Whether AppImages start in a sandbox here.
pub fn sandboxed() -> bool {
    launcher().is_some()
}

fn launcher() -> Option<&'static Path> {
    static PRESENT: OnceLock<bool> = OnceLock::new();
    let launcher = Path::new(LAUNCHER);
    PRESENT
        .get_or_init(|| launcher.is_file())
        .then_some(launcher)
}

fn quoted(path: &Path) -> String {
    format!("\"{}\"", path.display().to_string().replace('"', "\\\""))
}

fn plain(argument: &&str) -> bool {
    ![FILES, URIS].contains(argument)
}

fn exec_line(original: &str, id: &str, bundle: &Bundle, executable: &Path) -> String {
    let mut arguments: Vec<String> = original
        .split_whitespace()
        .skip(1)
        .filter(plain)
        .map(str::to_owned)
        .collect();
    let Some(sandbox) = launcher() else {
        return std::iter::once(quoted(executable))
            .chain(arguments)
            .collect::<Vec<_>>()
            .join(" ");
    };
    if bundle.chromium {
        chromium::enable_features(&mut arguments);
        chromium::load_autoscroll(&mut arguments);
    }
    [quoted(sandbox), SANDBOX.to_owned(), id.to_owned()]
        .into_iter()
        .chain(arguments.iter().map(|argument| forwarded(argument)))
        .collect::<Vec<_>>()
        .join(" ")
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Group {
    Main,
    Action,
    Other,
}

impl Group {
    fn of(header: &str) -> Self {
        if header == MAIN_GROUP {
            Self::Main
        } else if header.starts_with(ACTION_GROUP) {
            Self::Action
        } else {
            Self::Other
        }
    }

    fn keeps(self, key: &str) -> bool {
        let unlocalized = key.split_once('[').map_or(key, |(name, _)| name);
        match self {
            Self::Main => MAIN_KEYS.contains(&key) || LOCALIZED_KEYS.contains(&unlocalized),
            Self::Action => unlocalized == "Name" || key == "Icon",
            Self::Other => false,
        }
    }
}

/// What the app's windows call themselves when it doesn't say: the name of
/// its own desktop file, which its launcher here may not share.
fn window_class(bundle: &Bundle) -> Option<&str> {
    match bundle.entry.get(WINDOW_CLASS) {
        Some(_) => None,
        None => bundle.desktop_id.as_deref(),
    }
}

fn desktop_entry(id: &str, bundle: &Bundle, executable: &Path, icon: Option<&str>) -> String {
    let mut lines = Vec::new();
    let mut group = Group::Other;
    for line in bundle.entry_text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') {
            group = Group::of(trimmed);
            match group {
                Group::Main => {
                    lines.push(trimmed.to_owned());
                    lines.push(format!("TryExec={}", executable.display()));
                    if let Some(class) = window_class(bundle) {
                        lines.push(format!("{WINDOW_CLASS}={class}"));
                    }
                    if bundle.electron || bundle.chromium {
                        lines.push(format!("{CHROMIUM}=true"));
                    }
                }
                Group::Action => lines.extend([String::new(), trimmed.to_owned()]),
                Group::Other => {}
            }
            continue;
        }
        let Some((key, value)) = trimmed.split_once('=') else {
            continue;
        };
        match key.trim() {
            "Exec" if group != Group::Other => {
                lines.push(format!("Exec={}", exec_line(value, id, bundle, executable)));
            }
            "Icon" if group == Group::Main => {
                if let Some(icon) = icon {
                    lines.push(format!("Icon={icon}"));
                }
            }
            AUTOSTART_ARGUMENTS if group == Group::Main => {
                let arguments: Vec<&str> = value.split_whitespace().filter(plain).collect();
                lines.push(format!("{AUTOSTART_ARGUMENTS}={}", arguments.join(" ")));
            }
            key if group.keeps(key) => lines.push(trimmed.to_owned()),
            _ => {}
        }
    }
    lines.join("\n") + "\n"
}

pub fn remove(id: &str) -> Result<(), String> {
    let app = library::find(id)?;
    #[cfg(feature = "system")]
    forget_grants(id)?;
    fs::remove_file(&app.path).map_err(failed)?;
    fs::remove_file(&app.desktop).map_err(failed)?;
    startup::forget(&desktop_name(id)).map_err(failed)?;
    remove_icons(id);
    refresh_icons();
    if let Some(icon) = app.icon.filter(|icon| owned_icon(icon, &app.path)) {
        let _ = fs::remove_file(icon);
    }
    refresh_menus(&menu::applications());
    Ok(())
}

/// Takes back what the sandbox let the AppImage use; without a sandbox it
/// was never given anything.
#[cfg(feature = "system")]
fn forget_grants(id: &str) -> Result<(), String> {
    if sandboxed() {
        luft_dbus::runtime::block_on(super::grants::forget(id))
    } else {
        Ok(())
    }
}

fn owned_icon(icon: &Path, executable: &Path) -> bool {
    let beside: Option<PathBuf> = executable.parent().map(|folder| folder.join(".icons"));
    beside.is_some_and(|folder| icon.starts_with(folder))
}
