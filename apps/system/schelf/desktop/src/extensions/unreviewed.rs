use std::fs::OpenOptions;
use std::os::unix::fs::OpenOptionsExt;

use luft_app::dbus;
use luft_software::system::packager;
use zbus::Fd;

use super::request;

async fn ask<B>(method: &str, id: &str, body: &B) -> Result<(), String>
where
    B: serde::Serialize + zbus::DynamicType,
{
    packager()?
        .change::<_, ()>(method, body)
        .await
        .map_err(|error| dbus::explain(&error))?;
    request("Reload", id).await
}

/// Has the system copy the extension's folder as it is now to where only it
/// can change it, to run inside Luft. Asks for the person's password.
pub async fn install_copy(id: &str, path: &str) -> Result<(), String> {
    let folder = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW)
        .open(path)
        .map_err(|error| error.to_string())?;
    ask("InstallUnreviewedExtension", id, &(id, Fd::from(&folder))).await
}

/// Has the system let the extension run inside Luft from its folder, as it
/// changes. Asks for the person's password.
pub async fn run_from_folder(id: &str, path: &str) -> Result<(), String> {
    ask("AllowExtensionFolder", id, &(id, path)).await
}

/// Takes away the extension's copy and the approval of its folder, which
/// needs no password.
pub async fn stop(id: &str) -> Result<(), String> {
    ask("RemoveUnreviewedExtension", id, &(id,)).await
}
