use std::str::FromStr;

use crate::service::{Failure, Tandem, Window, windows};

const HANDLE_LENGTH: usize = 10;

#[derive(Debug, Clone)]
pub enum Target {
    Id(u64),
    Focused,
    Handle(String),
    Scoped(String, u64),
    App(String),
    Title(String),
}

pub fn is_handle(text: &str) -> bool {
    text.len() == HANDLE_LENGTH
        && text.starts_with(|character: char| character.is_ascii_lowercase())
        && text
            .chars()
            .all(|character| character.is_ascii_lowercase() || character.is_ascii_digit())
}

impl FromStr for Target {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, String> {
        if let Ok(id) = text.parse() {
            return Ok(Self::Id(id));
        }
        match text.split_once(':') {
            Some((handle, id)) if is_handle(handle) => id
                .parse()
                .map(|id| Self::Scoped(handle.into(), id))
                .map_err(|_| "Expected HANDLE:ID".into()),
            Some(("app", id)) if !id.is_empty() => Ok(Self::App(id.into())),
            Some(("title", title)) if !title.is_empty() => Ok(Self::Title(title.into())),
            _ if text == "focused" => Ok(Self::Focused),
            _ if is_handle(text) => Ok(Self::Handle(text.into())),
            _ => Err(
                "use a handle from tandem run, a window id, focused, app:ID or title:TEXT".into(),
            ),
        }
    }
}

async fn find(
    tandem: &Tandem,
    missing: &str,
    accept: impl Fn(&Window) -> bool,
) -> Result<Window, Failure> {
    windows(tandem, "")
        .await?
        .into_iter()
        .find(accept)
        .ok_or_else(|| Failure(format!("{missing}. tandem list shows the open windows.")))
}

fn same_app(window: &Window, id: &str) -> bool {
    window.app.eq_ignore_ascii_case(id)
        || window
            .app
            .rsplit('.')
            .next()
            .is_some_and(|last| last.eq_ignore_ascii_case(id))
}

impl Target {
    pub fn handle(&self) -> Option<&str> {
        match self {
            Self::Handle(handle) | Self::Scoped(handle, _) => Some(handle),
            _ => None,
        }
    }

    pub async fn resolve(&self, tandem: &Tandem) -> Result<Window, Failure> {
        match self {
            Self::Handle(handle) => Window::try_from(tandem.handle_window(handle).await?),
            Self::Scoped(handle, id) => windows(tandem, handle)
                .await?
                .into_iter()
                .find(|window| window.id == *id)
                .ok_or_else(|| Failure(format!("No window {id} belongs to {handle}"))),
            Self::Id(id) => {
                find(tandem, &format!("No window has the id {id}"), |window| {
                    window.id == *id
                })
                .await
            }
            Self::Focused => find(tandem, "No window is focused", |window| window.focused).await,
            Self::App(id) => {
                find(tandem, &format!("No window belongs to {id}"), |window| {
                    same_app(window, id)
                })
                .await
            }
            Self::Title(text) => {
                find(
                    tandem,
                    &format!("No window you can see has a title containing {text}"),
                    |window| window.title.to_lowercase().contains(&text.to_lowercase()),
                )
                .await
            }
        }
    }
}
