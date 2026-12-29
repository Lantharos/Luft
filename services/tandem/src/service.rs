use std::collections::HashMap;
use std::fmt;
use std::path::Path;

use luft_dbus_macros::introspect;
use zbus::{Connection, Fd, OwnedVariant};

#[introspect]
#[zbus::proxy(
    interface = "com.lantharos.Roof.Tandem",
    default_service = "com.lantharos.Roof.Tandem",
    default_path = "/com/lantharos/Roof/Tandem"
)]
pub trait Service {
    fn color(&self, rgb: u32) -> zbus::Result<()>;
    fn caption(&self, text: &str, at: &[i32]) -> zbus::Result<()>;
    fn request_desktop(&self) -> zbus::Result<()>;
    fn request_private(&self) -> zbus::Result<()>;
    fn list(&self, handle: &str) -> zbus::Result<Vec<HashMap<String, OwnedVariant>>>;
    fn handle_window(&self, handle: &str) -> zbus::Result<HashMap<String, OwnedVariant>>;
    fn focus(&self, window: u64) -> zbus::Result<()>;
    fn handoff(&self, window: u64, away: bool) -> zbus::Result<()>;
    fn draw(&self, window: u64, kind: &str, points: Vec<i32>, text: &str) -> zbus::Result<()>;
    fn sketch(&self, window: u64) -> zbus::Result<Vec<i32>>;
    fn mark(&self, window: u64, area: (i32, i32, i32, i32)) -> zbus::Result<()>;
    fn pointed(&self, window: u64) -> zbus::Result<Vec<i32>>;
    fn inspect(&self, window: u64) -> zbus::Result<String>;
    fn capture_window(&self, window: u64, output: Fd<'_>) -> zbus::Result<()>;
    fn capture_screen(&self, output: Fd<'_>) -> zbus::Result<()>;
    fn launch(&self, process: Fd<'_>, workspace: bool) -> zbus::Result<String>;
    fn wait_for_window(
        &self,
        unit: &str,
        timeout: u32,
    ) -> zbus::Result<HashMap<String, OwnedVariant>>;
    #[zbus(name = "Move")]
    fn move_to(&self, window: u64, x: f64, y: f64) -> zbus::Result<()>;
    fn click(&self, window: u64, x: f64, y: f64, button: u32, count: u32) -> zbus::Result<()>;
    #[allow(clippy::too_many_arguments)]
    fn drag(
        &self,
        window: u64,
        x: f64,
        y: f64,
        to_x: f64,
        to_y: f64,
        button: u32,
        modifiers: &str,
    ) -> zbus::Result<()>;
    fn scroll(&self, window: u64, x: f64, y: f64, dx: i32, dy: i32) -> zbus::Result<()>;
    #[zbus(name = "Type")]
    fn type_text(&self, window: u64, text: &str) -> zbus::Result<()>;
    fn key(&self, window: u64, combo: &str, hold: u32) -> zbus::Result<()>;
    fn stop(&self, handle: &str) -> zbus::Result<()>;
    fn finish(&self) -> zbus::Result<()>;
}

pub type Tandem = ServiceProxy<'static>;

pub async fn connect_session() -> Result<Tandem, Failure> {
    let connection = Connection::session().await?;
    Ok(ServiceProxy::new(&connection).await?)
}

pub async fn connect_display(bus: &Path) -> Result<Tandem, Failure> {
    let connection =
        zbus::connection::Builder::address(format!("unix:path={}", bus.display()).as_str())
            .build()
            .await?;
    Ok(ServiceProxy::new(&connection).await?)
}

#[derive(Debug)]
pub struct Failure(pub String);

impl fmt::Display for Failure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl From<zbus::Error> for Failure {
    fn from(error: zbus::Error) -> Self {
        match error {
            zbus::Error::MethodError(name, _, _)
                if name.as_str() == "org.freedesktop.DBus.Error.ServiceUnknown" =>
            {
                Self("Roof is not running".into())
            }
            zbus::Error::MethodError(_, Some(message), _) => Self(message),
            error => Self(error.to_string()),
        }
    }
}

impl From<std::io::Error> for Failure {
    fn from(error: std::io::Error) -> Self {
        Self(error.to_string())
    }
}

#[derive(Debug, Clone)]
pub struct Window {
    pub id: u64,
    pub app: String,
    pub name: String,
    pub title: String,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
    pub focused: bool,
    pub independent: bool,
    pub workspace: bool,
    pub paused: bool,
    pub access: String,
    pub handle: String,
}

fn field<T: TryFrom<OwnedVariant>>(
    fields: &HashMap<String, OwnedVariant>,
    name: &str,
) -> Result<T, Failure> {
    fields
        .get(name)
        .and_then(|value| value.try_clone().ok())
        .and_then(|value| T::try_from(value).ok())
        .ok_or_else(|| Failure(format!("Roof described a window without its {name}")))
}

impl TryFrom<HashMap<String, OwnedVariant>> for Window {
    type Error = Failure;

    fn try_from(fields: HashMap<String, OwnedVariant>) -> Result<Self, Failure> {
        Ok(Self {
            id: field(&fields, "id")?,
            app: field(&fields, "app")?,
            name: field(&fields, "name")?,
            title: field(&fields, "title")?,
            width: field(&fields, "width")?,
            height: field(&fields, "height")?,
            scale: field(&fields, "scale")?,
            focused: field(&fields, "focused")?,
            workspace: field(&fields, "workspace")?,
            independent: field(&fields, "independent")?,
            paused: field(&fields, "paused")?,
            access: field(&fields, "access")?,
            handle: field(&fields, "handle")?,
        })
    }
}

pub async fn windows(tandem: &Tandem, handle: &str) -> Result<Vec<Window>, Failure> {
    tandem
        .list(handle)
        .await?
        .into_iter()
        .map(Window::try_from)
        .collect()
}
