mod enroll;
mod error;
mod storage;

use std::sync::Arc;

use luft_dbus::idle::Idle;
use luft_dbus_macros::introspect;
use luft_policy::SignInWay;
use tokio::sync::Mutex;
use zbus::fdo::DBusProxy;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use crate::keyring;
use crate::rules::Rules;
use crate::store::{Person, Store};
use crate::watch::Watches;
use crate::ways::{self, Ways};
pub use error::Error;

pub const NAME: &str = "com.lantharos.SignIn1";
pub const PATH: &str = "/com/lantharos/SignIn1";
const ENROLL: &str = "com.lantharos.sign-in.enroll";
const PASSWORD_OFF: &str = "com.lantharos.sign-in.password-off";
const INSTALLER: &str = "com.lantharos.Installer1";
const ROOT: u32 = 0;

type Enrolled = (String, String);
type EnrolledKey = (String, String, bool, String);

pub struct SignIn {
    idle: Arc<Idle>,
    watches: Arc<Watches>,
    changing: Mutex<()>,
}

async fn caller(connection: &Connection, header: &Header<'_>) -> Result<(u32, String), Error> {
    let sender = header.sender().ok_or(Error::NotAuthorized)?;
    let uid = DBusProxy::new(connection)
        .await?
        .get_connection_unix_user(sender.clone().into())
        .await
        .map_err(zbus::Error::from)?;
    let name = ways::user_name(uid).ok_or(Error::NotAuthorized)?;
    Ok((uid, name))
}

async fn authorize(
    connection: &Connection,
    header: &Header<'_>,
    action: &str,
) -> Result<(), Error> {
    if luft_dbus::polkit::is_authorized(connection, header, action).await? {
        Ok(())
    } else {
        Err(Error::NotAuthorized)
    }
}

async fn from_installer(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
    let sender = header.sender().ok_or(Error::NotAuthorized)?;
    let installer = DBusProxy::new(connection)
        .await?
        .get_name_owner(INSTALLER.try_into()?)
        .await
        .map_err(|_| Error::NotAuthorized)?;
    if installer.as_str() == sender.as_str() {
        Ok(())
    } else {
        Err(Error::NotAuthorized)
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, Error> + Send + 'static,
) -> Result<T, Error> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| Error::Failed(error.to_string()))?
}

fn listed(person: &Person, rules: &Rules) -> (Vec<EnrolledKey>, Vec<Enrolled>) {
    (
        person
            .keys
            .iter()
            .map(|key| {
                (
                    key.id.clone(),
                    key.name.clone(),
                    key.lock_on_removal,
                    rules.standing(key).name().to_owned(),
                )
            })
            .collect(),
        person
            .cards
            .iter()
            .map(|card| (card.id.clone(), card.name.clone()))
            .collect(),
    )
}

async fn save_device(
    uid: u32,
    id: &str,
    secret: Option<&luft_keyring_wire::Secret>,
    save: impl FnOnce(&mut Person) + Send + 'static,
) -> Result<Person, Error> {
    let Some(secret) = secret.filter(|_| ways::private_homes()) else {
        return Ok(Store::system().change(uid, save)?);
    };
    let id = id.to_owned();
    let secret = secret.clone();
    blocking(move || {
        Ok(storage::change(uid, &id, Some(secret.expose()), || {
            Store::system().change(uid, |person| {
                person.unlocks_storage.push(id.clone());
                save(person);
            })
        })?)
    })
    .await
}

async fn revoke_storage<T: Send + 'static>(
    uid: u32,
    id: &str,
    save: impl FnOnce() -> std::io::Result<T> + Send + 'static,
) -> Result<T, Error> {
    let id = id.to_owned();
    blocking(move || Ok(storage::change(uid, &id, None, save)?)).await
}

impl SignIn {
    async fn add_key(
        &self,
        connection: &Connection,
        emitter: &SignalEmitter<'_>,
        uid: u32,
        name: String,
        pin: String,
    ) -> Result<String, Error> {
        let rules = Rules::signing_in();
        if !rules.allows(SignInWay::SecurityKey) {
            return Err(Error::managed());
        }
        let _changing = self.changing.lock().await;
        let known = Store::system().person(uid)?.keys;
        let runtime = tokio::runtime::Handle::current();
        let signals = emitter.to_owned();
        let enrolled = blocking(move || {
            enroll::security_key(&name, &pin, &known, &rules, |step| {
                let _ = runtime.block_on(Self::touch_security_key(&signals, step));
            })
        })
        .await?;
        let id = enrolled.record.id.clone();
        let old = enrolled.replaces.clone();
        let had_storage = old.as_ref().is_some_and(|prev| {
            Store::system()
                .person(uid)
                .is_ok_and(|person| person.unlocks_storage.iter().any(|key| key == prev))
        });
        let person = save_device(uid, &id, enrolled.secret.as_ref(), move |person| {
            person.keys.retain(|key| Some(&key.id) != old.as_ref());
            person.keys.push(enrolled.record);
        })
        .await?;
        if let Some(previous) = &enrolled.replaces
            && had_storage
            && ways::private_homes()
        {
            let remove = previous.clone();
            revoke_storage(uid, previous, move || {
                Store::system().change(uid, |person| {
                    person.unlocks_storage.retain(|key| key != &remove);
                })?;
                Ok(())
            })
            .await?;
        }
        if let Some(replaced) = &enrolled.replaces {
            self.watches
                .key_changed(uid, replaced, connection, &self.idle);
        }
        if let Some(secret) = enrolled.secret {
            keyring::key_added(uid, &id, secret.expose(), person.enrolled());
        }
        Self::changed(emitter, uid).await?;
        Ok(id)
    }

    pub fn new(idle: Arc<Idle>, watches: Arc<Watches>) -> Self {
        Self {
            idle,
            watches,
            changing: Mutex::new(()),
        }
    }

    /// Removes what `remove` picks, and turns password sign-in back on when
    /// nothing else would be left.
    async fn remove(
        &self,
        connection: &Connection,
        header: &Header<'_>,
        id: &str,
        remove: impl FnOnce(&mut Person) + Send + 'static,
    ) -> Result<(), Error> {
        let (uid, name) = caller(connection, header).await?;
        let _changing = self.changing.lock().await;
        let fingerprint = ways::has_fingerprints(&name);
        let target = id.to_owned();
        let update = move || {
            Store::system().change(uid, |person| {
                person.unlocks_storage.retain(|key| key != &target);
                remove(person);
                if !Ways::of(person, fingerprint).has_another() {
                    person.password = true;
                }
            })
        };
        if Store::system()
            .person(uid)?
            .unlocks_storage
            .iter()
            .any(|key| key == id)
        {
            revoke_storage(uid, id, update).await?;
        } else {
            update()?;
        }
        Ok(())
    }
}

#[introspect]
#[interface(name = "com.lantharos.SignIn1")]
impl SignIn {
    /// The ways the account `uid` signs in, best first, for the login and
    /// lock screens to open on the right one.
    async fn ways(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uid: u32,
    ) -> Result<Vec<String>, Error> {
        let _activity = self.idle.hold();
        let (caller_uid, caller_name) = caller(connection, &header).await?;
        if caller_uid != ROOT && caller_uid != uid && caller_name != "greetd" {
            return Err(Error::NotAuthorized);
        }
        let person = Store::system().person(uid)?;
        let has_prints = ways::user_name(uid).is_some_and(|name| ways::has_fingerprints(&name));
        if ways::locked(uid) {
            let rules = Rules::signing_in();
            let login = rules.login(&person, true);
            let fingerprint =
                rules.allows(SignInWay::Fingerprint) && ways::prepared(uid) && has_prints;
            return Ok(Ways::of(&login, fingerprint).names());
        }
        Ok(Rules::signing_in().ways(&person, has_prints).names())
    }

    /// The accounts whose enrolled security key or smart card is at the computer now. Only
    /// root may ask, since it tells who is there.
    async fn present(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<Vec<u32>, Error> {
        let _activity = self.idle.hold();
        if caller(connection, &header).await?.0 != ROOT {
            return Err(Error::NotAuthorized);
        }
        blocking(|| Ok(crate::present::accounts())).await
    }

    /// The caller's security keys, with whether taking each out locks and
    /// whether it counts (`counts`), must be added again to count (`add-again`)
    /// or doesn't count under the organization's policy (`refused`), and
    /// smart cards, whether they sign in with a password, and whether they
    /// could turn it off.
    async fn methods(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(Vec<EnrolledKey>, Vec<Enrolled>, bool, bool), Error> {
        let _activity = self.idle.hold();
        let (uid, name) = caller(connection, &header).await?;
        let person = Store::system().person(uid)?;
        let rules = Rules::signing_in();
        let ways = rules.ways(&person, ways::has_fingerprints(&name));
        let (keys, cards) = listed(&person, &rules);
        Ok((
            keys,
            cards,
            person.password || !rules.password_can_go_off(),
            ways.has_another() && rules.password_can_go_off(),
        ))
    }

    /// Whether a key that can sign in is plugged in, whether it has a PIN,
    /// and whether it checks fingerprints by itself.
    async fn find_security_key(&self) -> Result<(bool, bool, bool), Error> {
        let _activity = self.idle.hold();
        blocking(|| match enroll::plugged_key() {
            Ok((device, _)) => Ok((true, device.has_pin(), device.verifies_by_itself())),
            Err(Error::NoKey) => Ok((false, false, false)),
            Err(error) => Err(error),
        })
        .await
    }

    async fn add_security_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        pin: String,
    ) -> Result<String, Error> {
        let _activity = self.idle.hold();
        authorize(connection, &header, ENROLL).await?;
        let (uid, name) = caller(connection, &header).await?;
        self.add_key(connection, &emitter, uid, name, pin).await
    }

    /// Adds a key for the account `uid` that Install Luft is setting up,
    /// which only the installer may ask for.
    async fn add_security_key_for(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        uid: u32,
        pin: String,
    ) -> Result<String, Error> {
        let _activity = self.idle.hold();
        from_installer(connection, &header).await?;
        let name = ways::user_name(uid).ok_or(Error::NotAuthorized)?;
        self.add_key(connection, &emitter, uid, name, pin).await
    }

    async fn remove_security_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        authorize(connection, &header, ENROLL).await?;
        let (uid, _) = caller(connection, &header).await?;
        let remove_id = id.clone();
        self.remove(connection, &header, &id, move |person| {
            person.keys.retain(|key| key.id != remove_id)
        })
        .await?;
        self.watches.key_changed(uid, &id, connection, &self.idle);
        Ok(Self::changed(&emitter, uid).await?)
    }

    /// Whether taking the caller's key `id` out locks their sessions, once
    /// they signed in or unlocked with it. Turning it on while signed in
    /// with that key watches it at once.
    async fn set_lock_on_removal(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        id: String,
        lock: bool,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        authorize(connection, &header, ENROLL).await?;
        let (uid, _) = caller(connection, &header).await?;
        let _changing = self.changing.lock().await;
        let person = Store::system().change(uid, |person| {
            for key in person.keys.iter_mut().filter(|key| key.id == id) {
                key.lock_on_removal = lock;
            }
        })?;
        if !person.keys.iter().any(|key| key.id == id) {
            return Err(Error::Failed("There's no such key".into()));
        }
        self.watches.key_changed(uid, &id, connection, &self.idle);
        Ok(Self::changed(&emitter, uid).await?)
    }

    /// Whether a card with a certificate on it is in a reader, and its name.
    async fn find_smart_card(&self) -> Result<(bool, String), Error> {
        let _activity = self.idle.hold();
        blocking(|| {
            Ok(crate::card::inserted()
                .unwrap_or_default()
                .into_iter()
                .next()
                .map_or((false, String::new()), |found| (true, found.label)))
        })
        .await
    }

    async fn add_smart_card(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        pin: String,
    ) -> Result<String, Error> {
        let _activity = self.idle.hold();
        authorize(connection, &header, ENROLL).await?;
        let (uid, _) = caller(connection, &header).await?;
        let _changing = self.changing.lock().await;
        let known = Store::system().person(uid)?.cards;
        let enrolled = blocking(move || enroll::smart_card(&pin, &known)).await?;
        if !Rules::signing_in().admits_card(&enrolled.record.certificate) {
            return Err(Error::managed());
        }
        let id = enrolled.record.id.clone();
        let person = save_device(uid, &id, enrolled.secret.as_ref(), move |person| {
            person.cards.push(enrolled.record);
        })
        .await?;
        if let Some(secret) = enrolled.secret {
            keyring::key_added(uid, &id, secret.expose(), person.enrolled());
        }
        Self::changed(&emitter, uid).await?;
        Ok(id)
    }

    async fn remove_smart_card(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        authorize(connection, &header, ENROLL).await?;
        let (uid, _) = caller(connection, &header).await?;
        let remove_id = id.clone();
        self.remove(connection, &header, &id, move |person| {
            person.cards.retain(|card| card.id != remove_id)
        })
        .await?;
        Ok(Self::changed(&emitter, uid).await?)
    }

    /// Turns signing in with the password on or off. It only goes off while
    /// a security key, card or fingerprint can sign in instead.
    async fn set_password_sign_in(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        allowed: bool,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        let rules = Rules::signing_in();
        if !allowed && !rules.password_can_go_off() {
            return Err(Error::managed());
        }
        authorize(connection, &header, PASSWORD_OFF).await?;
        let (uid, name) = caller(connection, &header).await?;
        let _changing = self.changing.lock().await;
        let store = Store::system();
        if !allowed
            && !rules
                .ways(&store.person(uid)?, ways::has_fingerprints(&name))
                .has_another()
        {
            return Err(Error::NothingElse);
        }
        store.change(uid, |person| person.password = allowed)?;
        Ok(Self::changed(&emitter, uid).await?)
    }

    #[zbus(signal)]
    async fn changed(emitter: &SignalEmitter<'_>, uid: u32) -> zbus::Result<()>;

    #[zbus(signal)]
    async fn touch_security_key(emitter: &SignalEmitter<'_>, step: u32) -> zbus::Result<()>;
}
