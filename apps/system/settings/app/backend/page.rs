use adler::{App, Builder, State, command, commands};
use serde::Deserialize;
use tokio::sync::watch;

use super::connections::{bluetooth, network};
use super::devices::{
    audio, cursors, dictation, displays, keyboard, power, printers, shortcuts, tablets,
};
use super::personalization::{fonts, themes, wallpaper};
use super::protection::{encryption, keyring, privacy, remote, sharing};
use super::system::{accounts, apps, computer, language, updates};
use super::{extensions, preview};

/// A page of Settings.
#[derive(Deserialize, adler::Type, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Page {
    Home,
    Network,
    Bluetooth,
    Display,
    Sounds,
    Effects,
    Custom,
    NotificationSounds,
    Power,
    Input,
    Keyboard,
    Shortcuts,
    Dictation,
    Mouse,
    Pen,
    Printers,
    Appearance,
    Themes,
    Wallpaper,
    Taskbar,
    Gust,
    Glass,
    Desktop,
    Lock,
    Text,
    Icons,
    Pointer,
    CursorStore,
    Colors,
    Windows,
    Accessibility,
    Privacy,
    Encryption,
    Keyring,
    Remote,
    Sharing,
    Accounts,
    SignIn,
    Login,
    Apps,
    Defaults,
    Startup,
    Permissions,
    Language,
    System,
    Updates,
}

macro_rules! together {
    ($($source:expr),+ $(,)?) => {{
        tokio::join!($($source),+);
    }};
}

impl Page {
    /// Keeps what the page shows up to date, for as long as this is waited for.
    async fn follow(self, app: &App) {
        match self {
            Self::Home => together!(
                network::follow(app, false),
                bluetooth::follow(app, false),
                power::follow(app),
                audio::follow(app),
                displays::follow(app),
                encryption::follow(app),
                computer::storage(app),
                updates::follow(app, false, false),
            ),
            Self::Network => network::follow(app, !preview()).await,
            Self::Bluetooth => bluetooth::follow(app, !preview()).await,
            Self::Display => together!(displays::follow(app), displays::brightness(app)),
            Self::Sounds => audio::follow(app).await,
            Self::Power => together!(power::follow(app), power::history(app)),
            Self::Keyboard => together!(keyboard::follow(app), shortcuts::follow(app)),
            Self::Shortcuts => together!(shortcuts::follow(app), extensions::follow(app)),
            Self::Dictation => together!(
                dictation::follow(app),
                shortcuts::follow(app),
                extensions::follow(app),
            ),
            Self::Pen => together!(
                tablets::follow(app),
                displays::follow(app),
                power::follow(app),
            ),
            Self::Printers => printers::follow(app).await,
            Self::Pointer | Self::CursorStore => cursors::follow(app).await,
            Self::Appearance | Self::Taskbar | Self::Desktop => extensions::follow(app).await,
            Self::Themes => themes::load(app).await,
            Self::Wallpaper => together!(wallpaper::follow(app), displays::follow(app)),
            Self::Text => fonts::follow(app).await,
            Self::Lock => power::follow(app).await,
            Self::Privacy => together!(
                privacy::follow(app),
                keyring::follow(app),
                remote::status(app),
                encryption::follow(app),
            ),
            Self::Encryption => encryption::follow(app).await,
            Self::Keyring => keyring::follow(app).await,
            Self::Remote => remote::follow(app).await,
            Self::Sharing => sharing::follow(app).await,
            Self::Accounts | Self::SignIn => {
                together!(accounts::follow(app), encryption::follow(app));
            }
            Self::Login => accounts::login::follow(app).await,
            Self::Apps => {
                apps::defaults::load(app);
                apps::startup::load(app);
                apps::permissions::follow(app).await;
            }
            Self::Defaults => apps::defaults::load(app),
            Self::Startup => apps::startup::load(app),
            Self::Permissions => apps::permissions::follow(app).await,
            Self::Language => language::follow(app).await,
            Self::System => together!(computer::load(app), updates::follow(app, false, true)),
            Self::Updates => updates::follow(app, true, true).await,
            Self::Effects
            | Self::Custom
            | Self::NotificationSounds
            | Self::Input
            | Self::Mouse
            | Self::Gust
            | Self::Glass
            | Self::Icons
            | Self::Colors
            | Self::Windows
            | Self::Accessibility => {}
        }
    }

    /// Ends what goes on outside Settings for the page.
    async fn leave(self, app: &App) {
        match self {
            Self::Home | Self::Network => luft_network::close(),
            Self::Bluetooth if !preview() => bluetooth::leave(app).await,
            Self::Accounts | Self::SignIn if !preview() => accounts::sign_in::leave(app).await,
            _ => {}
        }
    }
}

struct Shown(watch::Sender<Option<Page>>);

/// Follows what a page shows, instead of what the last one did. Without a page, nothing is followed.
#[command]
fn show(shown: State<Shown>, page: Option<Page>) {
    shown.0.send_replace(page);
}

async fn follow(app: App, mut pages: watch::Receiver<Option<Page>>) {
    while pages.changed().await.is_ok() {
        loop {
            let shown = *pages.borrow_and_update();
            let Some(page) = shown else {
                break;
            };
            tokio::select! {
                () = async {
                    page.follow(&app).await;
                    std::future::pending().await
                } => {}
                _ = pages.changed() => {}
            }
            page.leave(&app).await;
        }
    }
}

pub fn pages(app: Builder) -> Builder {
    app.commands(commands![show]).setup(|app| {
        let (shown, pages) = watch::channel(None);
        app.manage(Shown(shown));
        adler::spawn(follow(app, pages));
        Ok(())
    })
}
