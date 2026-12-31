use luft_app::Empty;
use luft_app::dbus::{self, failed};
use serde::{Deserialize, Serialize};
use zbus::Proxy;

const NAME: &str = "com.lantharos.CrashReports1";
const PATH: &str = "/com/lantharos/CrashReports1";

#[derive(Serialize)]
pub struct CrashReportsState {
    available: bool,
    choice: String,
}

#[derive(Deserialize)]
pub struct CrashReportsChoice {
    choice: String,
}

async fn reports() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(failed)
}

pub async fn state(Empty {}: Empty) -> Result<CrashReportsState, String> {
    let reports = reports().await?;
    Ok(CrashReportsState {
        available: reports.get_property("Available").await.map_err(failed)?,
        choice: reports.get_property("Choice").await.map_err(failed)?,
    })
}

pub async fn choose(CrashReportsChoice { choice }: CrashReportsChoice) -> Result<(), String> {
    reports()
        .await?
        .call("SetChoice", &(choice,))
        .await
        .map_err(failed)
}
pub async fn reset(Empty {}: Empty) -> Result<(), String> {
    reports()
        .await?
        .call("ResetInstall", &())
        .await
        .map_err(failed)
}
