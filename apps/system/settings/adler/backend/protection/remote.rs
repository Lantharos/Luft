use adler::{App, Builder, FileDialog, Topic, command, commands, topics};
use futures_util::StreamExt;
use luft_i18n::t;
use luft_policy::Policy;
use settings_lib::L10N;
use settings_lib::protection::remote_login::service::{
    self, AuthorizedKey, REMOTE_LOGIN, RemoteLogin,
};
use settings_lib::protection::remote_login::{self, sessions};

use super::super::connections::network;
use super::super::system::accounts::people;
use super::super::{following, outside, unless_managed};

/// How others can sign in from another computer, unless nobody ever can.
static REMOTE: Topic<Option<RemoteLogin>> = Topic::new("remote-login");
/// The keys that can sign in as the person.
static KEYS: Topic<Option<Vec<AuthorizedKey>>> = Topic::new("authorized-keys");
/// Who is signed in from another computer.
static SESSIONS: Topic<Option<Vec<sessions::SshSession>>> = Topic::new("ssh-sessions");

/// Follows whether anyone can sign in from another computer.
pub async fn status(app: &App) {
    following(app, &REMOTE, async {
        let mut changes = REMOTE_LOGIN.changes().await?;
        loop {
            app.send(&REMOTE, &service::read().await?);
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

async fn publish_keys(app: &App) {
    app.send(&KEYS, &remote_login::keys().await.ok());
}

pub async fn follow(app: &App) {
    tokio::join!(
        status(app),
        publish_keys(app),
        network::load(app),
        people(app),
        following(
            app,
            &SESSIONS,
            sessions::observe(|sessions| app.send(&SESSIONS, &Some(sessions))),
        ),
    );
}

#[command]
async fn set_remote_login(enabled: bool) -> Result<(), String> {
    unless_managed(enabled && !Policy::load().remote_login.allowed)?;
    service::change("SetEnabled", &enabled).await
}

/// Lets others sign in with a password, not only with a key.
#[command]
async fn set_remote_passwords(allowed: bool) -> Result<(), String> {
    let policy = Policy::load().remote_login;
    unless_managed(allowed && !(policy.allowed && policy.passwords))?;
    service::change("SetPasswordLogin", &allowed).await
}

#[command]
async fn set_remote_on_public_networks(allowed: bool) -> Result<(), String> {
    service::change("SetPublicNetworks", &allowed).await
}

#[command]
async fn allow_remote_account(account: String, allowed: bool) -> Result<(), String> {
    service::change("SetAccountAllowed", &(account, allowed)).await
}

/// Reads the key in a file the person picks.
#[command]
async fn choose_authorized_key(app: App) -> adler::Result<Option<String>> {
    let dialog = FileDialog::new()
        .title(t!(L10N, "desktop-remote-login-choose-title"))
        .filter(t!(L10N, "desktop-remote-login-filter"), ["pub"]);
    let Some(file) = app.choose_file(dialog).await? else {
        return Ok(None);
    };
    Ok(Some(remote_login::read_key(&file)?))
}

#[command]
async fn add_authorized_key(app: App, key: String) -> Result<(), String> {
    remote_login::add_key(&key).await?;
    publish_keys(&app).await;
    Ok(())
}

#[command]
async fn remove_authorized_key(app: App, fingerprint: String) -> Result<(), String> {
    service::change::<_, ()>("RemoveAuthorizedKey", &fingerprint).await?;
    publish_keys(&app).await;
    Ok(())
}

#[command]
async fn disconnect_ssh_session(session: String) -> Result<(), String> {
    sessions::disconnect(&session).await
}

pub fn remote(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_remote_login,
        set_remote_passwords,
        set_remote_on_public_networks,
        allow_remote_account,
        choose_authorized_key,
        add_authorized_key,
        remove_authorized_key,
        disconnect_ssh_session,
    ]))
    .topics(topics![REMOTE, KEYS, SESSIONS])
}
