use super::{Sender, decode};
use futures_util::StreamExt;
use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::protection::remote_login::{self, service, sessions};

async fn keys(out: &Sender) {
    out.send(
        "settings.authorized",
        &remote_login::keys(Empty {}).await.ok(),
    );
}

async fn status(out: &Sender) -> Result<(), String> {
    let state = service::read().await?;
    out.send("settings.remote", &state);
    Ok(())
}

pub async fn observe(out: &Sender) -> Result<(), String> {
    out.send(
        "settings.remote.policy",
        &luft_policy::Policy::load().remote_login,
    );
    let follow = async {
        let changes = service::REMOTE_LOGIN.changes().await;
        if let Err(error) = status(out).await {
            out.send("settings.remote", &Value::Null);
            return Err(error);
        }
        let mut changes = changes?;
        while changes.next().await.is_some() {
            status(out).await?;
        }
        Ok(())
    };
    let (_, result, _, _, _, _) = tokio::join!(
        async {
            out.send(
                "settings.remote.network",
                &luft_network::network().await.ok(),
            );
        },
        follow,
        keys(out),
        async {
            out.send(
                "settings.remote.users",
                &settings_lib::users(Empty {}).await.ok(),
            );
        },
        async {
            out.send("settings.remote.sessions", &sessions::list().await.ok());
        },
        sessions::observe(|list| out.send("settings.remote.sessions", &list)),
    );
    result
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Enabled(bool),
    Passwords(bool),
    Public(bool),
    Allow { account: String, allowed: bool },
    ChooseKey,
    AddKey(remote_login::NewKey),
    RemoveKey(String),
    Disconnect(String),
}

pub async fn run(command: Value, out: &Sender) -> Result<Value, String> {
    use Command::*;
    let policy = luft_policy::Policy::load().remote_login;
    match decode(command)? {
        ChooseKey => return Ok(json!(remote_login::choose_key(Empty {}).await?)),
        Disconnect(id) => sessions::disconnect(id).await?,
        Enabled(true) if !policy.allowed => return Err(String::new()),
        Enabled(value) => service::change::<_, ()>("SetEnabled", &value).await?,
        Passwords(true) if !policy.passwords || !policy.allowed => return Err(String::new()),
        Passwords(value) => service::change::<_, ()>("SetPasswordLogin", &value).await?,
        Public(value) => service::change::<_, ()>("SetPublicNetworks", &value).await?,
        Allow { account, allowed } => {
            service::change::<_, ()>("SetAccountAllowed", &(account, allowed)).await?
        }
        AddKey(key) => {
            remote_login::add_key(key).await?;
            keys(out).await;
        }
        RemoveKey(fingerprint) => {
            service::change::<_, ()>("RemoveAuthorizedKey", &fingerprint).await?;
            keys(out).await;
        }
    }
    Ok(Value::Null)
}
