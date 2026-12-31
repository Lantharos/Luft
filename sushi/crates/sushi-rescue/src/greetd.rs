use std::io::{Read, Write};
use std::os::unix::net::UnixStream;

use anyhow::{Context, Result, ensure};
use serde::Deserialize;
use serde_json::{Value, json};
use sushi::ipc::password::{Secret, wipe};

const SOCKET: &str = "GREETD_SOCK";
const LONGEST_REPLY: usize = 1 << 20;
const LONGEST_ESCAPE: usize = 6;

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Asks {
    Visible,
    Secret,
    Info,
    Error,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Failure {
    AuthError,
    Error,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Reply {
    Success,
    Error {
        error_type: Failure,
        description: String,
    },
    AuthMessage {
        auth_message_type: Asks,
        auth_message: String,
    },
}

/// The sign-in service behind the login screen, so Rescue checks people by the same rules.
pub struct Greetd {
    stream: UnixStream,
}

impl Greetd {
    pub fn connect() -> Result<Self> {
        let socket = std::env::var_os(SOCKET).context("Rescue runs without greetd")?;
        Ok(Self {
            stream: UnixStream::connect(socket)?,
        })
    }

    pub fn begin(&mut self, user: &str) -> Result<Reply> {
        self.request(&json!({ "type": "create_session", "username": user }))
    }

    pub fn acknowledge(&mut self) -> Result<Reply> {
        self.request(&json!({ "type": "post_auth_message_response" }))
    }

    pub fn respond(&mut self, answer: &Secret) -> Result<Reply> {
        let mut message = Vec::with_capacity(answer.bytes().len() * LONGEST_ESCAPE + 64);
        message.extend_from_slice(br#"{"type":"post_auth_message_response","response":"#);
        serde_json::to_writer(&mut message, answer.text())?;
        message.push(b'}');
        let reply = self.send(&message);
        wipe(&mut message);
        reply
    }

    pub fn cancel(&mut self) -> Result<()> {
        self.request(&json!({ "type": "cancel_session" })).map(drop)
    }

    pub fn start(&mut self, command: &[String]) -> Result<bool> {
        let start = json!({
            "type": "start_session",
            "cmd": command,
            "env": ["TERM=linux", "XDG_SESSION_TYPE=tty"],
        });
        Ok(matches!(self.request(&start)?, Reply::Success))
    }

    fn request(&mut self, message: &Value) -> Result<Reply> {
        self.send(&serde_json::to_vec(message)?)
    }

    fn send(&mut self, message: &[u8]) -> Result<Reply> {
        let length = u32::try_from(message.len())?;
        self.stream.write_all(&length.to_ne_bytes())?;
        self.stream.write_all(message)?;
        let mut length = [0; 4];
        self.stream.read_exact(&mut length)?;
        let length = u32::from_ne_bytes(length) as usize;
        ensure!(length <= LONGEST_REPLY, "greetd sent too much");
        let mut reply = vec![0; length];
        self.stream.read_exact(&mut reply)?;
        serde_json::from_slice(&reply).context("greetd answered with something unknown")
    }
}
