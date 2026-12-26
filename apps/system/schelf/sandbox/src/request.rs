use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;

use serde::{Deserialize, Serialize};

pub const RESTORE_WINDOWS: &str = "SABINE_RESTORE_WINDOWS";

/// What a later launch, or Schelf, asks the app's running sandbox to do.
#[derive(Serialize, Deserialize)]
pub enum Request {
    Launch {
        arguments: Vec<String>,
        /// The windows the desktop asked this launch to bring back.
        windows: Option<String>,
    },
    Quit,
}

impl Request {
    pub fn launch(arguments: Vec<String>) -> Self {
        Self::Launch {
            arguments,
            windows: std::env::var(RESTORE_WINDOWS).ok(),
        }
    }

    pub fn send(&self, mut stream: UnixStream) -> std::io::Result<()> {
        let mut line = serde_json::to_vec(self)?;
        line.push(b'\n');
        stream.write_all(&line)
    }

    pub fn receive(stream: UnixStream) -> std::io::Result<Self> {
        let mut line = String::new();
        BufReader::new(stream).read_line(&mut line)?;
        Ok(serde_json::from_str(&line)?)
    }
}
