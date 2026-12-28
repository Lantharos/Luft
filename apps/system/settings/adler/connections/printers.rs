use super::decode;
use crate::Sender;
use futures_util::StreamExt;
use luft_dbus::failed;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::printers::{queue, read, setup};
use std::collections::HashMap;

pub async fn observe(out: &Sender) -> Result<(), String> {
    let proxy = queue::proxy().await?;
    let mut changes = proxy.receive_changed().await.map_err(failed)?;
    loop {
        out.send("settings.printers", &read().await?);
        if changes.next().await.is_none() {
            return Ok(());
        }
    }
}
#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Use(String),
    Devices,
    Drivers {
        id: String,
        model: String,
    },
    Add {
        device: String,
        driver: String,
        name: String,
        location: String,
    },
    Configure {
        name: String,
        options: HashMap<String, String>,
    },
    Remove(String),
    Default(String),
    Test(String),
    Cancel {
        printer: String,
        job: u32,
    },
}
pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Use(name) => queue::proxy()
            .await?
            .add_available(&name)
            .await
            .map_err(failed)?,
        Devices => return Ok(json!(setup::devices().await?)),
        Drivers { id, model } => return Ok(json!(setup::drivers(&id, &model).await?)),
        Add {
            device,
            driver,
            name,
            location,
        } => return Ok(json!(setup::add(&device, &driver, &name, &location).await?)),
        Configure { name, options } => setup::configure(&name, &options).await?,
        Remove(name) => setup::remove(&name).await?,
        Default(name) => queue::proxy()
            .await?
            .set_default(&name)
            .await
            .map_err(failed)?,
        Test(name) => {
            return Ok(json!(
                queue::proxy()
                    .await?
                    .print_test_page(&name)
                    .await
                    .map_err(failed)?
            ));
        }
        Cancel { printer, job } => queue::proxy()
            .await?
            .cancel_job(&printer, job)
            .await
            .map_err(failed)?,
    }
    Ok(Value::Null)
}
