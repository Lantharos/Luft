use std::{env, io, process::Stdio};
use tokio::{io::AsyncWriteExt, process::Command};

use super::chooser::{ChooserConfig, ChooserResponse};

pub async fn choose(config: ChooserConfig, parent: String) -> io::Result<ChooserResponse> {
    let mut child = Command::new(env::current_exe()?)
        .arg("--chooser")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .kill_on_drop(true)
        .spawn()?;
    let request = serde_json::to_vec(&(config, parent))?;
    child
        .stdin
        .take()
        .expect("piped input")
        .write_all(&request)
        .await?;
    let result = child.wait_with_output().await?;
    if !result.status.success() {
        return Err(io::Error::other(result.status.to_string()));
    }
    if result.stdout.is_empty() {
        return Ok(ChooserResponse::default());
    }
    Ok(serde_json::from_slice(&result.stdout)?)
}
