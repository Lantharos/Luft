use std::sync::Arc;
use std::time::Duration;

use luft_dbus_macros::introspect;
use tokio::sync::Mutex;
use tokio::task::spawn_blocking;
use tokio::time::timeout;
use zbus::OwnedFd;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use crate::access::{self, Access, CONFIGURE, DEVELOPER_TOOLS, SET_APPEARANCE};
use crate::error::Error;
use crate::idle::Idle;
use crate::options::Options;
use crate::store::{
    self, Config, Focus, LockLook, LockParts, SignInMethod, Store, Style, StyleChoice,
};
use crate::system::greetd::{Greetd, InitialSession};
use crate::system::sessions::{self, Session};
use crate::system::{accounts, consoles, users};
use crate::wallpaper;

pub struct Greeter {
    store: Store,
    greetd: Greetd,
    access: Access,
    idle: Arc<Idle>,
    writing: Mutex<()>,
    decoding: Mutex<()>,
}

const READ_LIMIT: Duration = Duration::from_secs(10);

impl Greeter {
    pub fn new(options: Options, idle: Arc<Idle>) -> Self {
        Self {
            greetd: Greetd::new(&options.state_dir),
            store: Store::new(options.state_dir),
            access: Access::new(options.unprivileged),
            idle,
            writing: Mutex::default(),
            decoding: Mutex::default(),
        }
    }

    async fn encode_wallpaper(&self, wallpaper: OwnedFd) -> Result<Vec<u8>, Error> {
        let _decoding = self.decoding.lock().await;
        wallpaper::encode(wallpaper.into()).await
    }

    fn shown_user(&self, config: &Config) -> Option<u32> {
        config
            .shown_user
            .or_else(|| users::regular_uid(&self.greetd.automatic_login()))
    }

    async fn remember_user(&self, name: &str, sign_in_method: SignInMethod) -> Result<(), Error> {
        let Some(uid) = users::regular_uid(name) else {
            return Ok(());
        };
        let _writing = self.writing.lock().await;
        self.store.save_user_sign_in_method(uid, sign_in_method)?;
        let mut config = self.store.config();
        config.shown_user = Some(uid);
        if let Some(on) = self.store.user_num_lock(uid) {
            config.num_lock = on;
        }
        self.store.save_config(&config)?;
        if let Some(arrangement) = self.store.user_displays(uid) {
            self.store.show_displays(&arrangement)?;
        }
        Ok(())
    }

    async fn change_config(&self, change: impl FnOnce(&mut Config)) -> Result<(), Error> {
        let _writing = self.writing.lock().await;
        let mut config = self.store.config();
        change(&mut config);
        Ok(self.store.save_config(&config)?)
    }

    fn start_automatically(
        &self,
        user: &str,
        sessions: &[Session],
        default_session: &str,
    ) -> Result<(), Error> {
        if std::path::Path::new("/sysroot/luft-accounts")
            .try_exists()
            .unwrap_or(true)
        {
            return Err(Error::NotSupported("Sign in to unlock your home".into()));
        }
        let session = sessions::preferred(sessions, default_session)
            .ok_or_else(|| Error::NotSupported("No sessions are installed".into()))?;
        Ok(self.greetd.set_initial_session(Some(InitialSession {
            user,
            command: &session.command(),
        }))?)
    }
}

async fn read_within<T: Send + 'static>(
    read: impl FnOnce() -> Result<T, Error> + Send + 'static,
) -> Result<T, Error> {
    match timeout(READ_LIMIT, spawn_blocking(read)).await {
        Ok(Ok(result)) => result,
        Ok(Err(_)) | Err(_) => Err(Error::invalid("The file couldn't be read")),
    }
}

fn require_regular_user(name: &str) -> Result<(), Error> {
    if users::is_regular(name) {
        Ok(())
    } else {
        Err(Error::InvalidArgs(format!(
            "{name} isn't a person who can sign in"
        )))
    }
}

fn session_named<'a>(sessions: &'a [Session], id: &str) -> Result<&'a Session, Error> {
    sessions
        .iter()
        .find(|session| session.id == id)
        .ok_or_else(|| Error::InvalidArgs(format!("There's no session called {id}")))
}

#[introspect]
#[interface(name = "com.lantharos.Greeter1")]
impl Greeter {
    #[zbus(property)]
    fn shared_wallpaper(&self) -> String {
        self.store
            .shared_wallpaper()
            .map(|path| path.to_string_lossy().into_owned())
            .unwrap_or_default()
    }

    #[zbus(property)]
    fn show_users(&self) -> bool {
        self.store.config().show_users
    }

    #[zbus(property)]
    fn hidden_users(&self) -> Vec<String> {
        self.store.config().hidden_users
    }

    #[zbus(property)]
    fn default_session(&self) -> String {
        self.store.config().default_session
    }

    #[zbus(property)]
    fn automatic_login(&self) -> String {
        self.greetd.automatic_login()
    }

    #[zbus(property)]
    fn developer_tools(&self) -> bool {
        self.store.developer_tools()
    }

    #[zbus(property)]
    fn sessions(&self) -> Vec<(String, String)> {
        sessions::discover()
            .into_iter()
            .map(|session| (session.id, session.name))
            .collect()
    }

    async fn set_appearance(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        wallpaper: OwnedFd,
        focus: (f64, f64),
        dark_wallpaper: OwnedFd,
        dark_focus: (f64, f64),
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, SET_APPEARANCE)
            .await?;
        let (focus, dark_focus) = (Focus::new(focus)?, Focus::new(dark_focus)?);
        let uid = access::caller_uid(connection, &header).await?;
        let dark = if dark_focus == focus && wallpaper::same_file(&wallpaper, &dark_wallpaper) {
            None
        } else {
            Some(self.encode_wallpaper(dark_wallpaper).await?)
        };
        let light = self.encode_wallpaper(wallpaper).await?;
        let _writing = self.writing.lock().await;
        Ok(self.store.save_user_wallpapers(
            uid,
            (&light, focus),
            dark.as_deref().map(|jpeg| (jpeg, dark_focus)),
        )?)
    }

    async fn set_displays(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        arrangement: OwnedFd,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, SET_APPEARANCE)
            .await?;
        let uid = access::caller_uid(connection, &header).await?;
        let arrangement = read_within(move || store::prepare_displays(arrangement.into())).await?;
        let _writing = self.writing.lock().await;
        self.store.save_user_displays(uid, &arrangement)?;
        if self.shown_user(&self.store.config()) == Some(uid) {
            self.store.show_displays(&arrangement)?;
        }
        Ok(())
    }

    async fn set_num_lock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        on: bool,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, SET_APPEARANCE)
            .await?;
        let uid = access::caller_uid(connection, &header).await?;
        let _writing = self.writing.lock().await;
        self.store.save_user_num_lock(uid, on)?;
        let mut config = self.store.config();
        if self.shown_user(&config) == Some(uid) {
            config.num_lock = on;
            self.store.save_config(&config)?;
        }
        Ok(())
    }

    async fn set_sign_in_method(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        method: String,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, SET_APPEARANCE)
            .await?;
        let method = SignInMethod::parse(&method)?;
        let uid = access::caller_uid(connection, &header).await?;
        let _writing = self.writing.lock().await;
        Ok(self.store.save_user_sign_in_method(uid, method)?)
    }

    #[allow(clippy::too_many_arguments)]
    async fn set_style(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        style: String,
        schedule: String,
        window: (f64, f64),
        coordinates: (f64, f64),
        rounded_corners: bool,
        lock: LockParts,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, SET_APPEARANCE)
            .await?;
        let style = StyleChoice::new(
            &style,
            schedule,
            window,
            coordinates,
            rounded_corners,
            LockLook::new(lock)?,
        )?;
        let uid = access::caller_uid(connection, &header).await?;
        let _writing = self.writing.lock().await;
        Ok(self.store.save_user_style(uid, &style)?)
    }

    async fn current_style(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uid: u32,
    ) -> Result<(String, u32, bool, LockParts), Error> {
        let _active = self.idle.hold();
        self.access.authorize_greeter(connection, &header).await?;
        let choice = self.store.user_style(uid);
        let (style, change) = choice
            .as_ref()
            .map_or((Style::Dark, None), StyleChoice::now);
        let seconds = change.map_or(0, |change| {
            u32::try_from(change.as_secs() + 1).expect("changes come within a day")
        });
        let rounded_corners = choice.as_ref().is_none_or(StyleChoice::rounded_corners);
        let lock = choice
            .as_ref()
            .map_or_else(LockLook::default, |choice| choice.lock().clone());
        Ok((style.name().into(), seconds, rounded_corners, lock.parts()))
    }

    async fn set_shared_wallpaper(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        wallpaper: OwnedFd,
        focus: (f64, f64),
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        let focus = Focus::new(focus)?;
        let jpeg = self.encode_wallpaper(wallpaper).await?;
        {
            let _writing = self.writing.lock().await;
            self.store.save_shared_wallpaper(&jpeg, focus)?;
        }
        Ok(self.shared_wallpaper_changed(&emitter).await?)
    }

    async fn clear_shared_wallpaper(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        {
            let _writing = self.writing.lock().await;
            self.store.clear_shared_wallpaper()?;
        }
        Ok(self.shared_wallpaper_changed(&emitter).await?)
    }

    async fn set_developer_tools(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        on: bool,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, DEVELOPER_TOOLS)
            .await?;
        if luft_policy::Policy::load()
            .developer
            .tools
            .is_some_and(|required| required != on)
        {
            return Err(Error::managed());
        }
        self.change_config(|config| config.developer_tools = on)
            .await?;
        self.developer_tools_changed(&emitter).await?;
        if !on {
            consoles::close(connection).await?;
        }
        Ok(())
    }

    async fn set_show_users(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        show: bool,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        self.change_config(|config| config.show_users = show)
            .await?;
        Ok(self.show_users_changed(&emitter).await?)
    }

    async fn set_hidden_users(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        users: Vec<String>,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        for user in &users {
            require_regular_user(user)?;
        }
        self.change_config(|config| config.hidden_users = users)
            .await?;
        Ok(self.hidden_users_changed(&emitter).await?)
    }

    async fn set_default_session(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        session: String,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        let sessions = sessions::discover();
        if !session.is_empty() {
            session_named(&sessions, &session)?;
        }
        {
            let _writing = self.writing.lock().await;
            let mut config = self.store.config();
            config.default_session = session;
            self.store.save_config(&config)?;
            let user = self.greetd.automatic_login();
            if !user.is_empty() {
                self.start_automatically(&user, &sessions, &config.default_session)?;
            }
        }
        Ok(self.default_session_changed(&emitter).await?)
    }

    async fn set_automatic_login(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        user: String,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access
            .authorize(connection, &header, CONFIGURE)
            .await?;
        {
            let _writing = self.writing.lock().await;
            if user.is_empty() {
                self.greetd.set_initial_session(None)?;
            } else if !luft_policy::Policy::load().accounts.automatic_sign_in {
                return Err(Error::managed());
            } else {
                require_regular_user(&user)?;
                let default_session = self.store.config().default_session;
                self.start_automatically(&user, &sessions::discover(), &default_session)?;
            }
        }
        Ok(self.automatic_login_changed(&emitter).await?)
    }

    async fn remember_session(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        username: String,
        session: String,
        sign_in_method: String,
    ) -> Result<(), Error> {
        let _active = self.idle.hold();
        self.access.authorize_greeter(connection, &header).await?;
        let sessions = sessions::discover();
        let session = session_named(&sessions, &session)?;
        let sign_in_method = SignInMethod::parse(&sign_in_method)?;
        self.remember_user(&username, sign_in_method).await?;
        accounts::remember_session(connection, &username, session)
            .await
            .map_err(|error| {
                eprintln!("Couldn't remember {username}'s session: {error}");
                Error::Failed("The session couldn't be remembered".into())
            })
    }
}
