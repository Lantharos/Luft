use luft_app::identity::permissions::{
    self, BUS, CAMERA, DEVICES, DOWNLOADS, FULL_ACCESS, MICROPHONE, NETWORK, NO, POWER, X11, YES,
};
use serde::Deserialize;
use zbus::Connection;

#[derive(Deserialize, specta::Type, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SandboxDevice {
    Usb,
    Serial,
}

#[derive(Deserialize, specta::Type, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SandboxSwitch {
    Internet,
    Downloads,
    X11,
    Microphone,
    Camera,
    Power,
}

impl SandboxSwitch {
    fn permission(self) -> &'static permissions::Permission {
        match self {
            Self::Internet => &NETWORK,
            Self::Downloads => &DOWNLOADS,
            Self::X11 => &X11,
            Self::Microphone => &MICROPHONE,
            Self::Camera => &CAMERA,
            Self::Power => &POWER,
        }
    }

    fn answer(self, on: bool) -> &'static [&'static str] {
        match (self, on) {
            (Self::Internet | Self::Downloads, false) => &[NO],
            (Self::X11 | Self::Microphone | Self::Camera | Self::Power, true) => &[YES],
            _ => &[],
        }
    }
}

impl SandboxDevice {
    fn name(self) -> &'static str {
        match self {
            Self::Usb => "usb",
            Self::Serial => "serial",
        }
    }
}

pub async fn full_access(connection: &Connection) -> zbus::Result<Vec<String>> {
    Ok(
        permissions::lookup(connection, FULL_ACCESS.table, FULL_ACCESS.id)
            .await?
            .into_iter()
            .filter(|(_, answer)| answer.first().map(String::as_str) == Some(YES))
            .map(|(app, _)| app)
            .collect(),
    )
}

async fn change(
    connection: &Connection,
    permission: &permissions::Permission,
    app: &str,
    edit: impl FnOnce(&mut Vec<String>),
) -> zbus::Result<()> {
    let mut values = permissions::values(connection, permission, app).await?;
    edit(&mut values);
    let values: Vec<&str> = values.iter().map(String::as_str).collect();
    permissions::set_values(connection, permission, app, &values).await
}

pub async fn set_switch(
    connection: &Connection,
    app: &str,
    switch: SandboxSwitch,
    on: bool,
) -> zbus::Result<()> {
    permissions::set_values(connection, switch.permission(), app, switch.answer(on)).await
}

pub async fn remove_service(connection: &Connection, app: &str, service: &str) -> zbus::Result<()> {
    change(connection, &BUS, app, |services| {
        services.retain(|kept| kept != service);
    })
    .await
}

pub async fn set_device(
    connection: &Connection,
    app: &str,
    device: SandboxDevice,
    on: bool,
) -> zbus::Result<()> {
    change(connection, &DEVICES, app, |devices| {
        devices.retain(|kept| kept != device.name());
        if on {
            devices.push(device.name().to_owned());
        }
    })
    .await
}
