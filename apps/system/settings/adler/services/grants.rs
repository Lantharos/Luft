use super::decode;
use luft_app::portal::{self, FileChooser};
use luft_software::apps::places::DriveTarget;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::app_permissions as grants;

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Permission(grants::PermissionChange),
    Revoke(grants::Revoke),
    Forget(grants::AppTarget),
    AddFolder { app: String, title: String },
    RemoveFolder(grants::Folder),
    Drives(grants::AppTarget),
    GiveDrive(DriveTarget),
    TakeDrive(DriveTarget),
    Device(grants::DeviceChange),
    Sandbox(grants::SwitchChange),
    RemoveService(grants::Service),
}

pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Permission(change) => grants::set(change).await?,
        Revoke(target) => grants::revoke_full_access(target).await?,
        Forget(target) => grants::forget_passwords(target).await?,
        AddFolder { app, title } => {
            let chooser = FileChooser {
                title: &title,
                ..Default::default()
            };
            if let Some(uri) = chooser.open_folder().await? {
                let folder = portal::uri_path(&uri)
                    .and_then(|path| path.into_os_string().into_string().ok())
                    .ok_or_else(String::new)?;
                grants::add_folder(grants::Folder { app, folder }).await?;
            }
        }
        RemoveFolder(folder) => grants::remove_folder(folder).await?,
        Drives(target) => return Ok(json!(grants::plugged_drives(target).await?)),
        GiveDrive(drive) => grants::give_drive(drive).await?,
        TakeDrive(drive) => grants::take_drive(drive).await?,
        Device(change) => grants::set_device(change).await?,
        Sandbox(change) => grants::set_switch(change).await?,
        RemoveService(target) => grants::remove_service(target).await?,
    }
    Ok(Value::Null)
}
