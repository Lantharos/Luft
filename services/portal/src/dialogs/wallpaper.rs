use std::fmt::Write as _;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use gio::glib::{self, Variant};
use gio::prelude::*;
use rustix::fs::{Mode, OFlags};
use sha2::{Digest, Sha256};

use super::roof;
use crate::portal::{ENDED, Results, SUCCESS, option, unknown};
use crate::schemas;

pub const INTERFACE: &str = "org.freedesktop.impl.portal.Wallpaper";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Wallpaper">
  <method name="SetWallpaperURI">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/>
  </method>
</interface></node>"#;
const LARGEST: u64 = 64 << 20;
const STORED_PREFIX: &str = "portal-";
const BACKGROUND: &str = "org.gnome.desktop.background";

type Asked = (glib::variant::ObjectPath, String, String, String, Results);

pub fn call(
    connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    let (Some((handle, app_id, _, uri, options)), "SetWallpaperURI") =
        (parameters.get::<Asked>(), method)
    else {
        return unknown(invocation, method);
    };
    let connection = connection.clone();
    glib::spawn_future_local(async move {
        let preview = option::<bool>(&options, "show-preview").unwrap_or(false);
        let lock_only = option::<String>(&options, "set-on").is_some_and(|on| on == "lockscreen");
        let code = if lock_only {
            eprintln!("luft-portal: {app_id} asked for a wallpaper on the lock screen alone");
            ENDED
        } else {
            set(&connection, handle.as_str(), &app_id, uri, preview).await
        };
        invocation.return_value(Some(&(code,).to_variant()));
    });
}

async fn set(
    connection: &gio::DBusConnection,
    handle: &str,
    app_id: &str,
    uri: String,
    preview: bool,
) -> u32 {
    let picture = match gio::spawn_blocking(move || load(&uri)).await {
        Ok(Ok(picture)) => picture,
        Ok(Err(error)) => {
            eprintln!("luft-portal: couldn't open the wallpaper for {app_id}: {error}");
            return ENDED;
        }
        Err(_) => return ENDED,
    };
    if preview {
        let confirmed = confirm(connection, handle, app_id, &picture).await;
        let response = roof::response(confirmed, "to set the wallpaper");
        if response != SUCCESS {
            return response;
        }
    }
    match gio::spawn_blocking(move || store(&picture)).await {
        Ok(Ok(stored)) => {
            use_wallpaper(&gio::File::for_path(stored).uri());
            SUCCESS
        }
        Ok(Err(error)) => {
            eprintln!("luft-portal: couldn't keep the wallpaper for {app_id}: {error}");
            ENDED
        }
        Err(_) => ENDED,
    }
}

async fn confirm(
    connection: &gio::DBusConnection,
    handle: &str,
    app_id: &str,
    picture: &[u8],
) -> anyhow::Result<bool> {
    let shown = glib::user_runtime_dir().join(format!("luft-{}", stored_name(picture)));
    let (written, bytes) = (shown.clone(), picture.to_vec());
    gio::spawn_blocking(move || write_private(&written, &bytes))
        .await
        .map_err(|_| anyhow::anyhow!("the preview wasn't written"))??;
    let confirmed = roof::confirm(
        connection,
        handle,
        "ConfirmWallpaper",
        (handle, app_id, shown.to_string_lossy().as_ref()).to_variant(),
    )
    .await;
    let _ = fs::remove_file(&shown);
    confirmed
}

fn write_private(path: &Path, bytes: &[u8]) -> io::Result<()> {
    OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?
        .write_all(bytes)
}

fn load(uri: &str) -> io::Result<Vec<u8>> {
    let unusable = |reason: &str| io::Error::new(io::ErrorKind::InvalidData, reason.to_owned());
    let (path, _) = glib::filename_from_uri(uri).map_err(io::Error::other)?;
    let flags = OFlags::RDONLY | OFlags::NONBLOCK | OFlags::CLOEXEC;
    let file = File::from(rustix::fs::open(&path, flags, Mode::empty())?);
    let metadata = file.metadata()?;
    if !metadata.is_file() {
        return Err(unusable("it isn't a file"));
    }
    if metadata.len() > LARGEST {
        return Err(unusable("it's larger than 64 MB"));
    }
    let mut bytes = Vec::new();
    file.take(LARGEST).read_to_end(&mut bytes)?;
    let (kind, _) = gio::content_type_guess(Some(&path), bytes.as_slice());
    if !kind.starts_with("image/") {
        return Err(unusable("it isn't a picture"));
    }
    Ok(bytes)
}

fn store(picture: &[u8]) -> io::Result<PathBuf> {
    let folder = glib::user_data_dir().join("backgrounds");
    fs::create_dir_all(&folder)?;
    let name = stored_name(picture);
    let stored = folder.join(&name);
    fs::write(&stored, picture)?;
    for entry in fs::read_dir(&folder)?.flatten() {
        let earlier = entry.file_name();
        if earlier != *name
            && earlier
                .as_encoded_bytes()
                .starts_with(STORED_PREFIX.as_bytes())
            && let Err(error) = fs::remove_file(entry.path())
        {
            eprintln!("luft-portal: couldn't remove the earlier wallpaper: {error}");
        }
    }
    Ok(stored)
}

fn stored_name(picture: &[u8]) -> String {
    let digest = Sha256::digest(picture);
    let mut name = STORED_PREFIX.to_owned();
    for byte in &digest[..8] {
        let _ = write!(name, "{byte:02x}");
    }
    name
}

fn use_wallpaper(uri: &str) {
    let mut set = Vec::new();
    if let Some(background) = schemas::open(BACKGROUND) {
        set.extend([
            background.set_string("picture-uri", uri),
            background.set_string("picture-uri-dark", uri),
            background.set_string("picture-options", "zoom"),
        ]);
    }
    if let Some(kestrel) = schemas::open(schemas::KESTREL) {
        set.extend([
            kestrel.set_string("live-wallpaper", ""),
            kestrel.set_string("live-wallpaper-dark", ""),
            kestrel.set_value("wallpaper-focus", &(0.5, 0.5).to_variant()),
            kestrel.set_value("wallpaper-focus-dark", &(0.5, 0.5).to_variant()),
            kestrel.set_string("wallpaper-shuffle", ""),
        ]);
    }
    for error in set.into_iter().filter_map(Result::err) {
        eprintln!("luft-portal: couldn't change the wallpaper setting: {error}");
    }
    gio::Settings::sync();
}
