use super::decode;
use crate::Sender;
use luft_app::Empty;
use serde::Deserialize;
use serde_json::Value;
use settings_lib::login;

pub(super) async fn people(out: &Sender) {
    out.send("settings.users", &settings_lib::users(Empty {}).await.ok());
}

pub async fn observe(out: &Sender) -> Result<(), String> {
    tokio::join!(
        people(out),
        login::observe(|value| out.send("settings.login", &value)),
        async {
            out.send("settings.login", &login::read().await.ok().flatten());
        }
    );
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Wallpaper,
    Individual,
    ShowUsers(bool),
    HiddenUsers(Vec<String>),
    Session(String),
}

pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Wallpaper => return Ok(Value::Bool(login::choose_wallpaper(Empty {}).await?)),
        Individual => login::change("ClearSharedWallpaper", &()).await?,
        ShowUsers(enabled) => login::change("SetShowUsers", &enabled).await?,
        HiddenUsers(users) => login::change("SetHiddenUsers", &users).await?,
        Session(session) => login::change("SetDefaultSession", &session).await?,
    }
    Ok(Value::Null)
}
