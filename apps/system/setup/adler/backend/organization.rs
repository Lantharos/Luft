use std::future::pending;

use adler::{App, Topic, command};
use setup_lib::joining::{self, Code, Joining, Stick};

/// An organization’s file on a stick that’s plugged in.
pub static STICK: Topic<Option<Stick>> = Topic::new("stick");

pub async fn watch_sticks(app: App) -> Result<(), String> {
    app.send(&STICK, &joining::on_sticks().await?);
    joining::watch(|stick| app.send(&STICK, &stick), pending::<()>()).await;
    Ok(())
}

/// Finds the organization a code belongs to.
#[command]
pub async fn join_with_code(code: String) -> Result<Joining, String> {
    joining::from_code(Code { code }).await
}
