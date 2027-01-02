use adler::{App, Builder, Topic, command, commands, topics};
use settings_lib::app_permissions::{
    self as grants, AppAccess, DriveTarget, PluggedDrive, SandboxDevice, SandboxSwitch, Switchable,
};

use super::super::super::{following, outside};

/// What each app may do, unless nothing keeps track of it.
static APP_ACCESS: Topic<Option<Vec<AppAccess>>> = Topic::new("app-access");

pub async fn follow(app: &App) {
    following(
        app,
        &APP_ACCESS,
        grants::observe(|apps| app.send(&APP_ACCESS, &Some(apps))),
    )
    .await;
}

/// Allows or refuses what an app asked for.
#[command]
async fn set_app_permission(
    app: String,
    permission: Switchable,
    allowed: bool,
) -> Result<(), String> {
    grants::set(&app, permission, allowed).await
}

/// Puts an app that could reach everything back in its sandbox.
#[command]
async fn revoke_full_access(app: String, app_image: bool) -> Result<(), String> {
    grants::revoke_full_access(&app, app_image).await
}

/// Forgets which passwords an app may read.
#[command]
async fn forget_app_passwords(app: String) -> Result<(), String> {
    grants::forget_passwords(&app).await
}

#[command]
async fn give_folder(app: String, folder: String) -> Result<(), String> {
    grants::add_folder(&app, &folder).await
}

#[command]
async fn take_folder(app: String, folder: String) -> Result<(), String> {
    grants::remove_folder(&app, &folder).await
}

/// The drives plugged in now that an app could be given.
#[command]
async fn read_plugged_drives(app: String) -> Result<Vec<PluggedDrive>, String> {
    grants::plugged_drives(&app).await
}

#[command]
async fn give_drive(drive: DriveTarget) -> Result<(), String> {
    grants::give_drive(drive).await
}

#[command]
async fn take_drive(drive: DriveTarget) -> Result<(), String> {
    grants::take_drive(drive).await
}

/// Lets an app use devices of a kind.
#[command]
async fn set_app_device(app: String, device: SandboxDevice, allowed: bool) -> Result<(), String> {
    grants::set_device(&app, device, allowed).await
}

/// Opens or closes a part of an app’s sandbox.
#[command]
async fn set_app_sandbox(app: String, part: SandboxSwitch, allowed: bool) -> Result<(), String> {
    grants::set_switch(&app, part, allowed).await
}

/// Keeps an app from talking to a service.
#[command]
async fn take_service(app: String, service: String) -> Result<(), String> {
    grants::remove_service(&app, &service).await
}

pub fn permissions(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_app_permission,
        revoke_full_access,
        forget_app_passwords,
        give_folder,
        take_folder,
        read_plugged_drives,
        give_drive,
        take_drive,
        set_app_device,
        set_app_sandbox,
        take_service,
    ]))
    .topics(topics![APP_ACCESS])
}
