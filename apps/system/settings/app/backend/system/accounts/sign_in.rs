use adler::{App, Builder, Channel, State, Topic, command, commands, topics};
use luft_security_keys::{FoundSecurityKey, SignInChange};
use settings_lib::sign_in::{self as ways, FoundSmartCard, SignInMethods, fingerprints};
use tokio::sync::{Mutex, Notify};

use super::super::super::outside;
use fingerprints::{EnrollProgress, Fingerprints};

/// The security keys and smart cards that sign the person in.
static SIGN_IN_METHODS: Topic<Option<SignInMethods>> = Topic::new("sign-in-methods");
/// The fingerprint reader and the fingers it knows, unless there is none.
static FINGERPRINTS: Topic<Option<Fingerprints>> = Topic::new("fingerprints");

/// Waits for a key, a card or a finger, one at a time.
#[derive(Default)]
struct Waiting {
    stop: Notify,
    reader: Mutex<()>,
}

async fn publish_methods(app: &App) {
    app.send(&SIGN_IN_METHODS, &ways::methods().await.ok());
}

async fn publish_fingerprints(app: &App) {
    app.send(&FINGERPRINTS, &fingerprints::list().await.ok().flatten());
}

pub async fn load(app: &App) {
    tokio::join!(publish_methods(app), publish_fingerprints(app));
}

/// Stops waiting, and lets go of the fingerprint reader.
pub async fn leave(app: &App) {
    let waiting = app.state::<Waiting>();
    waiting.stop.notify_waiters();
    drop(waiting.reader.lock().await);
}

impl Waiting {
    /// What was found, or nothing once it’s no longer wanted.
    async fn find<T>(
        &self,
        device: impl Future<Output = Result<T, String>>,
    ) -> Result<Option<T>, String> {
        tokio::select! {
            found = device => found.map(Some),
            () = self.stop.notified() => Ok(None),
        }
    }
}

/// Waits for a security key to be plugged in.
#[command]
async fn find_security_key(waiting: State<Waiting>) -> Result<Option<FoundSecurityKey>, String> {
    waiting.find(ways::wait_for_key()).await
}

/// Waits for a smart card in a reader.
#[command]
async fn find_smart_card(waiting: State<Waiting>) -> Result<Option<FoundSmartCard>, String> {
    waiting.find(ways::wait_for_card()).await
}

/// Stops waiting for a key, a card or a finger.
#[command]
fn stop_waiting(waiting: State<Waiting>) {
    waiting.stop.notify_waiters();
}

/// Adds the key that’s plugged in, and says each time it wants to be touched.
#[command]
async fn add_security_key(
    app: App,
    pin: String,
    touch: Channel<u32>,
) -> Result<SignInChange, String> {
    let change = ways::enroll_key(pin, move |step| touch.send(step)).await?;
    publish_methods(&app).await;
    Ok(change)
}

#[command]
async fn remove_security_key(app: App, id: String) -> Result<SignInChange, String> {
    let change = ways::remove_key(&id).await?;
    publish_methods(&app).await;
    Ok(change)
}

/// Locks the screen when a key is unplugged.
#[command]
async fn lock_without_key(app: App, id: String, lock: bool) -> Result<SignInChange, String> {
    let change = ways::set_lock(&id, lock).await?;
    publish_methods(&app).await;
    Ok(change)
}

#[command]
async fn add_smart_card(app: App, pin: String) -> Result<SignInChange, String> {
    let change = ways::add_card(&pin).await?;
    publish_methods(&app).await;
    Ok(change)
}

#[command]
async fn remove_smart_card(app: App, id: String) -> Result<SignInChange, String> {
    let change = ways::remove_card(&id).await?;
    publish_methods(&app).await;
    Ok(change)
}

/// Adds a finger, and says how each touch of the reader went.
#[command]
async fn add_fingerprint(
    app: App,
    waiting: State<Waiting>,
    finger: String,
    touched: Channel<EnrollProgress>,
) -> Result<(), String> {
    let added = {
        let _reader = waiting.reader.lock().await;
        fingerprints::enroll(
            &finger,
            move |progress| touched.send(progress),
            waiting.stop.notified(),
        )
        .await
    };
    publish_fingerprints(&app).await;
    added
}

#[command]
async fn remove_fingerprint(app: App, finger: String) -> Result<(), String> {
    fingerprints::delete(&finger).await?;
    publish_fingerprints(&app).await;
    Ok(())
}

pub fn sign_in(app: Builder) -> Builder {
    app.commands(outside(commands![
        find_security_key,
        find_smart_card,
        stop_waiting,
        add_security_key,
        remove_security_key,
        lock_without_key,
        add_smart_card,
        remove_smart_card,
        add_fingerprint,
        remove_fingerprint,
    ]))
    .topics(topics![SIGN_IN_METHODS, FINGERPRINTS])
    .setup(|app| {
        app.manage(Waiting::default());
        Ok(())
    })
}
