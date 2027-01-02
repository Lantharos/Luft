use std::path::{Path, PathBuf};

use luft_i18n::t;
use serde::Deserialize;

use crate::apps::flatpak::Permissions;
use crate::l10n::L10N;

const MANIFEST: &str = "App.toml";
const RESOURCES: &str = "resources";
/// Where Sabine and Adler put an app inside its AppImage.
const APPS: [&str; 2] = ["/usr/lib/sabine", "/usr/lib/adler"];
const READ_ONLY: &str = ":ro";
const FILESYSTEMS: [&str; 7] = [
    "home",
    "xdg-desktop",
    "xdg-documents",
    "xdg-download",
    "xdg-music",
    "xdg-pictures",
    "xdg-videos",
];
const DEVICES: [&str; 3] = ["usb", "serial", "all"];
const PLAYBACK: &str = "playback";
const MICROPHONE: &str = "microphone";
const CAMERA: &str = "camera";
const POWER: &str = "power";
/// What `windows` takes, and the device word Schelf shows for it.
const CAPTURE: &str = "capture";
const WINDOWS: &str = "windows";
const DOWNLOADS: &str = "xdg-download";
const HOME: &str = "home";
const KESTREL: &str = "com.lantharos.Kestrel";
const ROOF: &str = "com.lantharos.Roof";
/// Name spaces of the desktop's own services, which an app that owned a name
/// in them could stand in for.
const DESKTOP_NAMESPACES: [&str; 6] = [
    "org.freedesktop",
    "org.gnome",
    "org.kde",
    "com.canonical",
    "org.ayatana",
    "org.a11y",
];
const PLAYERS: &str = "org.mpris.MediaPlayer2";
const REFUSED_NAMES: [&str; 7] = [
    ROOF,
    KESTREL,
    "org.freedesktop.impl.portal",
    "org.freedesktop.portal.Flatpak",
    "org.freedesktop.Flatpak",
    "org.freedesktop.systemd1",
    "org.freedesktop.DBus",
];

/// What a Sabine or Adler app says about its sandbox in the `[sandbox]` table of its
/// manifest.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Declaration {
    pub network: bool,
    pub filesystems: Vec<String>,
    pub devices: Vec<String>,
    pub talk: Vec<String>,
    /// Session bus names it owns, such as its media player.
    pub own: Vec<String>,
    /// Whether it speaks to PipeWire itself, which every sandbox reaches.
    pub pipewire: bool,
    /// Whether it draws through X11, where apps see each other's windows
    /// and typing.
    pub x11: bool,
    /// Whether it records sound.
    pub microphone: bool,
    /// Whether it uses cameras.
    pub camera: bool,
    /// Whether it hears about sleep, the screen lock and the battery.
    pub power: bool,
    /// Whether it records the windows it picks, such as a game, and shows
    /// overlays over them, as `windows = "capture"` asks.
    pub record_windows: bool,
    /// Why it asks to run outside a sandbox, when it does.
    pub unsandboxed: Option<String>,
}

impl Default for Declaration {
    fn default() -> Self {
        Self {
            network: true,
            filesystems: Vec::new(),
            devices: Vec::new(),
            talk: Vec::new(),
            own: Vec::new(),
            pipewire: false,
            x11: false,
            microphone: false,
            camera: false,
            power: false,
            record_windows: false,
            unsandboxed: None,
        }
    }
}

#[derive(Deserialize)]
struct Manifest {
    sandbox: Option<Table>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Table {
    network: Option<bool>,
    #[serde(default)]
    filesystems: Vec<String>,
    #[serde(default)]
    devices: Vec<String>,
    #[serde(default)]
    talk: Vec<String>,
    #[serde(default)]
    own: Vec<String>,
    #[serde(default)]
    pipewire: bool,
    #[serde(default)]
    x11: bool,
    #[serde(default)]
    microphone: bool,
    #[serde(default)]
    camera: bool,
    #[serde(default)]
    power: bool,
    windows: Option<String>,
    #[serde(default)]
    unsandboxed: bool,
    reason: Option<String>,
}

/// Whether `path` inside an AppImage is the manifest of a Sabine or Adler
/// app, such as `/usr/lib/adler/APP-ID/resources/App.toml`.
pub fn is_manifest(path: &Path) -> bool {
    let resources = path.parent().filter(|folder| folder.ends_with(RESOURCES));
    path.file_name().is_some_and(|name| name == MANIFEST)
        && resources
            .and_then(Path::parent)
            .and_then(Path::parent)
            .is_some_and(|folder| APPS.iter().any(|apps| folder == Path::new(apps)))
}

/// The bus name a `talk` entry reaches, and the one object on it when the
/// entry is scoped to an object, as `name@/object/path`.
pub fn talk_target(entry: &str) -> (&str, Option<&str>) {
    match entry.split_once('@') {
        Some((name, path)) => (name, Some(path)),
        None => (entry, None),
    }
}

/// Whether every sandbox reaches what `entry` names already.
pub fn given_to_every_app(entry: &str) -> bool {
    matches!(
        talk_target(entry),
        (
            "com.lantharos.Roof.Share",
            Some("/com/lantharos/Roof/Share")
        ) | (ROOF, Some("/com/lantharos/Roof/WindowCapture"))
            | (
                "com.lantharos.Roof.Appearance",
                Some("/com/lantharos/Roof/Appearance")
            )
            | (
                "com.lantharos.Roof.Sounds",
                Some("/com/lantharos/Roof/Sounds")
            )
    )
}

/// Whether an app may be given `entry` on the session bus: names that would
/// let it widen its own sandbox are never given, apart from the objects
/// every sandbox reaches.
fn callable(entry: &str) -> bool {
    if given_to_every_app(entry) {
        return true;
    }
    let (name, path) = talk_target(entry);
    let bare = name.strip_suffix(".*").unwrap_or(name);
    let elements: Vec<&str> = bare.split('.').collect();
    let valid = elements.len() >= 2
        && elements.iter().all(|element| {
            !element.is_empty()
                && !element.starts_with(|character: char| character.is_ascii_digit())
                && element
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || "_-".contains(character))
        });
    valid
        && path.is_none_or(|path| bare == name && object_path(path))
        && !REFUSED_NAMES.iter().any(|refused| {
            bare == *refused
                || bare.starts_with(&format!("{refused}."))
                || refused.starts_with(&format!("{bare}."))
        })
}

/// Whether an app may own `name`: never a name of the desktop's own
/// services, nor every media player's at once.
fn ownable(name: &str) -> bool {
    let bare = name.strip_suffix(".*").unwrap_or(name);
    let overlaps = |namespace: &str| {
        bare == namespace
            || bare.starts_with(&format!("{namespace}."))
            || namespace.starts_with(&format!("{bare}."))
    };
    let every_player =
        bare != name && (bare == PLAYERS || PLAYERS.starts_with(&format!("{bare}.")));
    talk_target(name).1.is_none()
        && callable(name)
        && !DESKTOP_NAMESPACES
            .iter()
            .any(|namespace| overlaps(namespace))
        && !every_player
}

fn object_path(path: &str) -> bool {
    path == "/"
        || path.strip_prefix('/').is_some_and(|elements| {
            elements.split('/').all(|element| {
                !element.is_empty()
                    && element
                        .chars()
                        .all(|character| character.is_ascii_alphanumeric() || character == '_')
            })
        })
}

impl Declaration {
    /// Reads the declaration from an app's manifest.
    pub fn read(manifest: &str) -> Result<Self, String> {
        let manifest: Manifest = toml::from_str(manifest).map_err(|error| error.to_string())?;
        let Some(table) = manifest.sandbox else {
            return Ok(Self::default());
        };
        if table.unsandboxed {
            let reason = table
                .reason
                .map(|reason| reason.trim().to_owned())
                .filter(|reason| !reason.is_empty() && !reason.contains('\n'))
                .ok_or_else(|| t!(L10N, "software-declaration-no-reason"))?;
            return Ok(Self {
                unsandboxed: Some(reason),
                ..Self::default()
            });
        }
        if table.reason.is_some() {
            return Err(t!(L10N, "software-declaration-stray-reason"));
        }
        if let Some(place) = table
            .filesystems
            .iter()
            .find(|place| !FILESYSTEMS.contains(&place.strip_suffix(READ_ONLY).unwrap_or(place)))
        {
            return Err(t!(
                L10N,
                "software-declaration-folder",
                folder = place.as_str()
            ));
        }
        if let Some(device) = table
            .devices
            .iter()
            .find(|device| !DEVICES.contains(&device.as_str()))
        {
            return Err(t!(
                L10N,
                "software-declaration-device",
                device = device.as_str()
            ));
        }
        if let Some(name) = table.talk.iter().find(|name| !callable(name)) {
            return Err(t!(L10N, "software-declaration-talk", name = name.as_str()));
        }
        if let Some(name) = table.own.iter().find(|name| !ownable(name)) {
            return Err(t!(L10N, "software-declaration-own", name = name.as_str()));
        }
        if let Some(windows) = table
            .windows
            .as_deref()
            .filter(|windows| *windows != CAPTURE)
        {
            return Err(t!(L10N, "software-declaration-windows", access = windows));
        }
        Ok(Self {
            network: table.network.unwrap_or(true),
            filesystems: table.filesystems,
            devices: table.devices,
            talk: table.talk,
            own: table.own,
            pipewire: table.pipewire,
            x11: table.x11,
            microphone: table.microphone,
            camera: table.camera,
            power: table.power,
            record_windows: table.windows.is_some(),
            unsandboxed: None,
        })
    }

    /// Whether what it asked for already takes in your Downloads folder.
    fn reaches_downloads(&self) -> bool {
        self.filesystems.iter().any(|place| {
            [DOWNLOADS, HOME].contains(&place.strip_suffix(READ_ONLY).unwrap_or(place))
                && !place.ends_with(READ_ONLY)
        })
    }

    /// What a sandbox made from the declaration opens, in Flatpak's words, as
    /// Schelf shows every app's access: what it asked for, and your Downloads
    /// folder, which every sandboxed app starts with. Sound is in words of
    /// its own, since this sandbox tells playing from recording.
    pub fn permissions(&self) -> Permissions {
        self.opened(true)
    }

    /// The same for a sandbox whose Downloads folder you may have turned off.
    pub fn opened(&self, downloads: bool) -> Permissions {
        let owned = |names: &[&str]| names.iter().map(|name| (*name).to_owned()).collect();
        let mut shared = Vec::new();
        if self.network {
            shared.push("network".to_owned());
        }
        let mut sockets: Vec<String> = owned(&["wayland", PLAYBACK]);
        if self.x11 {
            shared.push("ipc".to_owned());
            sockets.push("x11".to_owned());
        }
        let mut filesystems = self.filesystems.clone();
        if downloads && !self.reaches_downloads() {
            filesystems.push(DOWNLOADS.to_owned());
        }
        let given = [
            (self.microphone, MICROPHONE),
            (self.camera, CAMERA),
            (self.power, POWER),
            (self.record_windows, WINDOWS),
        ];
        Permissions {
            shared,
            sockets,
            devices: std::iter::once("dri".to_owned())
                .chain(self.devices.iter().cloned())
                .chain(
                    given
                        .into_iter()
                        .filter(|(given, _)| *given)
                        .map(|(_, name)| name.to_owned()),
                )
                .collect(),
            filesystems,
            session_bus: self.extra_talk().chain(self.own.iter().cloned()).collect(),
            system_bus: Vec::new(),
        }
    }

    /// The names it calls beyond what every sandbox reaches.
    pub fn extra_talk(&self) -> impl Iterator<Item = String> {
        self.talk
            .iter()
            .filter(|entry| !given_to_every_app(entry))
            .cloned()
    }

    /// The folders it asked for, and whether it may change them.
    pub fn folders(&self) -> Vec<(PathBuf, bool)> {
        self.filesystems
            .iter()
            .filter_map(|place| {
                let (name, read_only) = match place.strip_suffix(READ_ONLY) {
                    Some(name) => (name, true),
                    None => (place.as_str(), false),
                };
                let folder = match name {
                    "home" => dirs::home_dir(),
                    "xdg-desktop" => dirs::desktop_dir(),
                    "xdg-documents" => dirs::document_dir(),
                    "xdg-download" => dirs::download_dir(),
                    "xdg-music" => dirs::audio_dir(),
                    "xdg-pictures" => dirs::picture_dir(),
                    "xdg-videos" => dirs::video_dir(),
                    _ => None,
                }?;
                Some((folder, !read_only))
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_an_app_asks_for() {
        let declaration = Declaration::read(
            "[app]\nid = \"io.github.alice.Notes\"\n\n[sandbox]\nnetwork = false\nfilesystems = [\"xdg-documents\", \"xdg-download:ro\"]\ndevices = [\"usb\"]\ntalk = [\"org.mpris.MediaPlayer2.notes\"]\n",
        )
        .unwrap();
        assert!(!declaration.network);
        assert_eq!(
            declaration.filesystems,
            ["xdg-documents", "xdg-download:ro"]
        );
        assert_eq!(declaration.devices, ["usb"]);
        assert_eq!(declaration.talk, ["org.mpris.MediaPlayer2.notes"]);
    }

    #[test]
    fn an_app_asks_to_record_windows() {
        let declaration = Declaration::read("[sandbox]\nwindows = \"capture\"\n").unwrap();
        assert!(declaration.record_windows);
        assert!(
            declaration
                .permissions()
                .devices
                .contains(&WINDOWS.to_owned())
        );
        assert!(Declaration::read("[sandbox]\nwindows = \"control\"\n").is_err());
    }

    #[test]
    fn an_unsandboxed_app_says_why() {
        let declaration = Declaration::read(
            "[sandbox]\nunsandboxed = true\nreason = \"It manages your containers.\"\n",
        )
        .unwrap();
        assert_eq!(
            declaration.unsandboxed.as_deref(),
            Some("It manages your containers.")
        );
        assert!(Declaration::read("[sandbox]\nunsandboxed = true\n").is_err());
    }

    #[test]
    fn names_that_widen_the_sandbox_are_refused() {
        for name in [
            "org.freedesktop.impl.portal.PermissionStore",
            "org.freedesktop.Flatpak",
            "org.freedesktop.*",
            "org.freedesktop.systemd1",
        ] {
            assert!(!callable(name), "{name}");
        }
        assert!(callable("org.mpris.MediaPlayer2.*"));
        assert!(callable("org.freedesktop.FileManager1"));
    }

    #[test]
    fn talk_scoped_to_one_object() {
        assert!(callable("org.example.Shell@/org/example/Shell/Appearance"));
        assert!(callable(
            "com.lantharos.Roof.Sounds@/com/lantharos/Roof/Sounds"
        ));
        for entry in [
            "com.lantharos.Roof@/com/lantharos/Roof/DriveAccess",
            "org.freedesktop.systemd1@/org/freedesktop/systemd1",
            "org.example.*@/org/example",
            "org.example.Shell@org/example",
            "org.example.Shell@/org/example/",
        ] {
            assert!(!callable(entry), "{entry}");
        }
        let declaration = Declaration::read(
            "[sandbox]\ntalk = [\"com.lantharos.Roof.Appearance@/com/lantharos/Roof/Appearance\", \"org.example.Shell@/org/example/Shell\"]\n",
        )
        .unwrap();
        assert_eq!(
            declaration.permissions().session_bus,
            ["org.example.Shell@/org/example/Shell"]
        );
    }
}
