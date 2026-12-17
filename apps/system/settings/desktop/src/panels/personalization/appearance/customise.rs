use luft_app::dbus;
use serde::Deserialize;
use specta::Type;
use zbus::Proxy;

const APPEARANCE: &str = "com.lantharos.Roof.Appearance";
const PATH: &str = "/com/lantharos/Roof/Appearance";
const INTERFACE: &str = "com.lantharos.Roof.Appearance";

#[derive(Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum CustomisePart {
    #[serde(rename = "")]
    Everything,
    Wallpaper,
    Taskbar,
    Colour,
    Themes,
    Lock,
}

impl CustomisePart {
    fn name(&self) -> &'static str {
        match self {
            Self::Everything => "",
            Self::Wallpaper => "wallpaper",
            Self::Taskbar => "taskbar",
            Self::Colour => "colour",
            Self::Themes => "themes",
            Self::Lock => "lock",
        }
    }
}

#[derive(Deserialize, Type)]
pub struct Customise {
    part: CustomisePart,
}

#[derive(Deserialize, Type)]
pub struct ThemeFile {
    uri: String,
}

async fn call(method: &str, argument: &str) -> Result<(), String> {
    Proxy::new(dbus::session().await?, APPEARANCE, PATH, INTERFACE)
        .await
        .map_err(dbus::failed)?
        .call::<_, _, ()>(method, &(argument,))
        .await
        .map_err(dbus::failed)
}

pub async fn customise(Customise { part }: Customise) -> Result<(), String> {
    call("Customise", part.name()).await
}

pub async fn import_theme(ThemeFile { uri }: ThemeFile) -> Result<(), String> {
    call("ImportTheme", &uri).await
}
