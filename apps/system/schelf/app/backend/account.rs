use std::cell::{Cell, RefCell};

use adler::{App, Channel, State, Topic, Type, blocking, command};
use schelf_core::store::invited::signin::{self, SignIn, SignInCode};
use schelf_core::store::invited::{self, AccountState, follows};
use serde::Serialize;
use tokio::time::sleep;

use super::preview;

/// Who is signed in to schelf.store, and what they were invited to. Empty until it's known.
pub static PROFILE: Topic<Option<AccountState>> = Topic::new("profile").from_setup();

#[derive(Default)]
pub struct Profile {
    shown: RefCell<Option<AccountState>>,
    /// Whether this window shows the account at all.
    hidden: Cell<bool>,
    /// Counts the times someone started to sign in, which ends the one before.
    attempt: Cell<u32>,
}

pub fn start(app: &App, for_file: bool) {
    let profile = app.manage(Profile::default());
    profile.hidden.set(for_file || preview::on());
    app.send(&PROFILE, &None);
    if profile.hidden.get() {
        return;
    }
    let app = app.clone();
    adler::spawn(async move {
        show(&app, &profile).await;
        let signed_in = {
            let shown = profile.shown.borrow();
            shown.as_ref().is_some_and(|state| state.account.is_some())
        };
        if signed_in && let Err(error) = change(&app, &profile, invited::refresh).await {
            eprintln!("Schelf could not ask about the account: {error}");
        }
    });
}

/// Looks again at who is signed in, which any answer of the store can change.
pub fn look_again(app: &App) {
    let profile = app.state::<Profile>();
    if !profile.hidden.get() {
        let app = app.clone();
        adler::spawn(async move { show(&app, &profile).await });
    }
}

async fn show(app: &App, profile: &Profile) {
    let state = Some(blocking(invited::state).await);
    if *profile.shown.borrow() != state {
        app.send(&PROFILE, &state);
        profile.shown.replace(state);
    }
}

/// Runs something that can change the account, and shows what it is then either way.
async fn change(
    app: &App,
    profile: &Profile,
    work: impl FnOnce() -> Result<(), String> + Send + 'static,
) -> Result<(), String> {
    preview::refuse()?;
    let changed = blocking(work).await;
    show(app, profile).await;
    changed
}

/// Asks the store about the account again.
#[command]
pub async fn refresh_account(app: App, profile: State<Profile>) -> Result<(), String> {
    change(&app, &profile, invited::refresh).await
}

/// Forgets what there was to tell about the account.
#[command]
pub async fn dismiss_notices(app: App, profile: State<Profile>) -> Result<(), String> {
    change(&app, &profile, follows::dismiss).await
}

/// How signing in ended.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum SignedIn {
    Approved,
    Declined,
    Expired,
    Cancelled,
}

/// Signs in on a page in the browser, which `approval` names, and waits until that's decided.
#[command]
pub async fn sign_in(
    app: App,
    profile: State<Profile>,
    approval: Channel<SignInCode>,
) -> Result<SignedIn, String> {
    preview::refuse()?;
    let attempt = profile.attempt.get() + 1;
    profile.attempt.set(attempt);
    let asked = blocking(signin::start).await?;
    let mut interval = asked.interval;
    approval.send(asked);
    loop {
        sleep(interval).await;
        if profile.attempt.get() != attempt {
            return Ok(SignedIn::Cancelled);
        }
        match blocking(move || signin::poll(interval)).await? {
            SignIn::Waiting(next) => interval = next,
            SignIn::Approved => {
                show(&app, &profile).await;
                return Ok(SignedIn::Approved);
            }
            SignIn::Declined => return Ok(SignedIn::Declined),
            SignIn::Expired => return Ok(SignedIn::Expired),
        }
    }
}

/// Stops waiting for the browser.
#[command]
pub fn cancel_sign_in(profile: State<Profile>) {
    profile.attempt.set(profile.attempt.get() + 1);
    signin::cancel();
}

/// Signs out of schelf.store.
#[command]
pub async fn sign_out(app: App, profile: State<Profile>) -> Result<(), String> {
    change(&app, &profile, invited::sign_out).await
}
