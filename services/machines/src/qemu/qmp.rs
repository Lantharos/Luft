//! QEMU's machine protocol over the control socket each machine keeps open:
//! commands answered by id, and the events QEMU sends as things happen.

use std::collections::HashMap;
use std::io::IoSlice;
use std::os::fd::{AsFd, BorrowedFd};
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};

use anyhow::{Context, Result, anyhow, bail};
use rustix::net::{SendAncillaryBuffer, SendAncillaryMessage, SendFlags, sendmsg};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tokio::net::unix::{OwnedReadHalf, OwnedWriteHalf};
use tokio::sync::{mpsc, oneshot};

pub struct Event {
    pub name: String,
    pub data: Value,
}

type Pending = Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>;

pub struct Qmp {
    writer: tokio::sync::Mutex<OwnedWriteHalf>,
    pending: std::sync::Arc<Pending>,
    next: AtomicU64,
}

impl Qmp {
    /// Connects to a machine's control socket. Events go to `events` until
    /// QEMU closes the socket, which ends the channel.
    pub async fn connect(socket: &Path, events: mpsc::UnboundedSender<Event>) -> Result<Self> {
        let stream = UnixStream::connect(socket)
            .await
            .with_context(|| format!("connecting to {}", socket.display()))?;
        let (reader, writer) = stream.into_split();
        let mut reader = BufReader::new(reader);
        let mut greeting = String::new();
        reader.read_line(&mut greeting).await?;
        if !greeting.contains("\"QMP\"") {
            bail!("QEMU didn't greet");
        }
        let pending: std::sync::Arc<Pending> = Default::default();
        tokio::spawn(read(reader, pending.clone(), events));
        let qmp = Self {
            writer: tokio::sync::Mutex::new(writer),
            pending,
            next: AtomicU64::new(1),
        };
        qmp.call("qmp_capabilities", json!({})).await?;
        Ok(qmp)
    }

    fn expect(&self) -> (u64, oneshot::Receiver<Result<Value, String>>) {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (sender, receiver) = oneshot::channel();
        self.pending.lock().unwrap().insert(id, sender);
        (id, receiver)
    }

    async fn answer(
        name: &str,
        receiver: oneshot::Receiver<Result<Value, String>>,
    ) -> Result<Value> {
        receiver
            .await
            .map_err(|_| anyhow!("The machine stopped before answering {name}"))?
            .map_err(|error| anyhow!("{name}: {error}"))
    }

    pub async fn call(&self, name: &str, arguments: Value) -> Result<Value> {
        let (id, receiver) = self.expect();
        let mut line = json!({ "execute": name, "arguments": arguments, "id": id }).to_string();
        line.push('\n');
        self.writer
            .lock()
            .await
            .write_all(line.as_bytes())
            .await
            .context("The machine's control socket closed")?;
        Self::answer(name, receiver).await
    }

    /// Hands QEMU a file descriptor under `name`, to use with commands such as
    /// `add_client`.
    pub async fn give_fd(&self, name: &str, fd: BorrowedFd<'_>) -> Result<()> {
        let (id, receiver) = self.expect();
        let line = format!(
            "{}\n",
            json!({ "execute": "getfd", "arguments": { "fdname": name }, "id": id })
        );
        let writer = self.writer.lock().await;
        let stream: &UnixStream = writer.as_ref();
        let mut sent = 0;
        while sent == 0 {
            stream.writable().await?;
            sent = match stream.try_io(tokio::io::Interest::WRITABLE, || {
                let fds = [fd];
                let mut space =
                    [std::mem::MaybeUninit::uninit(); rustix::cmsg_space!(ScmRights(1))];
                let mut control = SendAncillaryBuffer::new(&mut space);
                control.push(SendAncillaryMessage::ScmRights(&fds));
                sendmsg(
                    stream.as_fd(),
                    &[IoSlice::new(line.as_bytes())],
                    &mut control,
                    SendFlags::NOSIGNAL,
                )
                .map_err(std::io::Error::from)
            }) {
                Ok(sent) => sent,
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => 0,
                Err(error) => return Err(error.into()),
            };
        }
        let mut rest = &line.as_bytes()[sent..];
        while !rest.is_empty() {
            stream.writable().await?;
            match stream.try_write(rest) {
                Ok(count) => rest = &rest[count..],
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {}
                Err(error) => return Err(error.into()),
            }
        }
        drop(writer);
        Self::answer("getfd", receiver).await.map(drop)
    }
}

async fn read(
    mut reader: BufReader<OwnedReadHalf>,
    pending: std::sync::Arc<Pending>,
    events: mpsc::UnboundedSender<Event>,
) {
    let mut line = String::new();
    loop {
        line.clear();
        match reader.read_line(&mut line).await {
            Ok(0) | Err(_) => break,
            Ok(_) => {}
        }
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if let Some(name) = message.get("event").and_then(Value::as_str) {
            let data = message.get("data").cloned().unwrap_or(Value::Null);
            let _ = events.send(Event {
                name: name.to_owned(),
                data,
            });
            continue;
        }
        let Some(id) = message.get("id").and_then(Value::as_u64) else {
            continue;
        };
        let Some(sender) = pending.lock().unwrap().remove(&id) else {
            continue;
        };
        let answer = match message.get("error") {
            Some(error) => Err(error
                .get("desc")
                .and_then(Value::as_str)
                .unwrap_or("QEMU refused")
                .to_owned()),
            None => Ok(message.get("return").cloned().unwrap_or(Value::Null)),
        };
        let _ = sender.send(answer);
    }
    pending.lock().unwrap().clear();
}
