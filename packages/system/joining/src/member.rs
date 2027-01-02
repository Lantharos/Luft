use gio::prelude::*;
use luft_app::dbus::service::{Service, get};
use luft_app::dbus::{explain, failed};
use luft_app::portal::{self, Filter};
use serde::{Deserialize, Serialize};
use specta::Type;

const ORGANIZATION: Service = Service {
    name: "com.lantharos.Organization1",
    path: "/com/lantharos/Organization1",
    interface: "com.lantharos.Organization1",
};

/// The organization this computer belongs to.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Member {
    pub name: Option<String>,
    address: String,
    key: String,
    computer: String,
}

pub async fn current() -> Result<Member, String> {
    let properties = ORGANIZATION.read().await?.unwrap_or_default();
    let text = |key| get::<String>(&properties, key).unwrap_or_default();
    Ok(Member {
        name: Some(text("Name")).filter(|name| !name.is_empty()),
        address: text("Address"),
        key: text("Key"),
        computer: text("Computer"),
    })
}

#[derive(Deserialize, Type)]
pub struct Join {
    text: String,
}

pub async fn join(Join { text }: Join) -> Result<(), String> {
    ORGANIZATION
        .change::<_, ()>("Join", &(text,))
        .await
        .map_err(|error| explain(&error))
}

#[derive(Deserialize, Type)]
pub struct Leave {
    title: String,
    files: String,
}

/// Asks for the organization's release file and leaves with it; false when none was chosen.
pub async fn leave(Leave { title, files }: Leave) -> Result<bool, String> {
    let filter = Filter {
        name: &files,
        patterns: vec!["*.toml".to_owned()],
    };
    let Some(uri) = portal::open_file(&title, filter).await? else {
        return Ok(false);
    };
    let path = gio::File::for_uri(&uri)
        .path()
        .ok_or_else(|| failed("the release file has no path"))?;
    let text = tokio::fs::read_to_string(path).await.map_err(failed)?;
    ORGANIZATION
        .change::<_, ()>("Leave", &(text,))
        .await
        .map_err(|error| explain(&error))?;
    Ok(true)
}
