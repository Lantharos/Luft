use super::{Sender, decode};
use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::protection::keyring::{
    self,
    bus::{self, SSH, STATUS},
};

pub async fn observe(out: &Sender) -> Result<(), String> {
    tokio::join!(
        keyring::watch::observe(|data| out.send("settings.keyring", &data)),
        async {
            out.send(
                "settings.keyring",
                &keyring::snapshot::read().await.ok().flatten(),
            );
        }
    );
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Action {
    Lock,
    Unlock,
    SetPin(bool),
    Screen(bool),
    Reseal,
    Access,
    Forget(String),
    Clear,
    Generate(keyring::Generate),
    PublicKey(String),
    Confirm(keyring::Confirm),
    Load(String),
    Remove(String),
}

pub async fn run(command: Value) -> Result<Value, String> {
    use Action::*;
    match decode(command)? {
        Lock => bus::call::<_, ()>(STATUS, "Lock", &()).await?,
        Unlock => return Ok(json!(bus::call::<_, bool>(STATUS, "Unlock", &()).await?)),
        SetPin(on) => return Ok(json!(bus::call::<_, bool>(STATUS, "SetPin", &(on,)).await?)),
        Screen(on) => bus::set_property(STATUS, "LockWithScreen", on).await?,
        Reseal => keyring::reseal(Empty {}).await?,
        Access => return Ok(json!(keyring::access(Empty {}).await?)),
        Forget(app) => return Ok(json!(keyring::confirmed("ForgetApp", &(app,)).await?)),
        Clear => return Ok(json!(keyring::confirmed("ClearHistory", &()).await?)),
        Generate(key) => return Ok(json!(keyring::generate(key).await?)),
        PublicKey(id) => {
            return Ok(json!(
                bus::call::<_, String>(SSH, "PublicKey", &(id,)).await?
            ));
        }
        Confirm(data) => keyring::set_confirm(data).await?,
        Load(id) => bus::call::<_, ()>(SSH, "SetLoaded", &(id, true)).await?,
        Remove(id) => bus::call::<_, ()>(SSH, "Remove", &(id,)).await?,
    }
    Ok(Value::Null)
}
