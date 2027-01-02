use std::os::fd::{AsFd, OwnedFd};

use futures_util::{Stream, StreamExt};
use luft_dbus::{explain, objects, session};
use serde::Serialize;
use serde::de::DeserializeOwned;
use zbus::proxy::{Builder, CacheProperties};
use zbus::{DynamicType, Fd, OwnedFd as BusFd, Proxy, Type};

use crate::types::{Action, App, Button, Change, Command, Host, Machine, NewMachine};

pub const NAME: &str = "com.lantharos.Machines1";
pub const PATH: &str = "/com/lantharos/Machines1";

/// Why the service refused: `kind` is the last part of its D-Bus error name,
/// such as `NeedsReview` or `Gone`, and `message` says it in English.
#[derive(Debug)]
pub struct Refused {
    pub kind: Option<String>,
    pub message: String,
}

impl Refused {
    fn unnamed(message: impl ToString) -> Self {
        Self {
            kind: None,
            message: message.to_string(),
        }
    }

    fn by(error: &zbus::Error) -> Self {
        Self {
            kind: luft_dbus::error::kind(error),
            message: explain(error),
        }
    }

    pub fn needs_review(&self) -> bool {
        self.kind.as_deref() == Some("NeedsReview")
    }
}

impl std::fmt::Display for Refused {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.message)
    }
}

pub enum Signal {
    Changed(Box<Machine>),
    Removed(String),
    Thumbnail(String),
}

type Answer<T = ()> = Result<T, Refused>;

async fn proxy() -> Answer<Proxy<'static>> {
    Builder::new(session().await.map_err(Refused::unnamed)?)
        .destination(NAME)
        .path(PATH)
        .interface(NAME)
        .cache_properties(CacheProperties::No)
        .build()
        .await
        .map_err(|error| Refused::by(&error))
}

async fn call<B, R>(method: &str, body: &B) -> Answer<R>
where
    B: Serialize + DynamicType,
    R: DeserializeOwned + Type,
{
    proxy()
        .await?
        .call(method, body)
        .await
        .map_err(|error| Refused::by(&error))
}

async fn call_json<B, R>(method: &str, body: &B) -> Answer<R>
where
    B: Serialize + DynamicType,
    R: DeserializeOwned,
{
    let text: String = call(method, body).await?;
    serde_json::from_str(&text).map_err(Refused::unnamed)
}

fn json(value: &impl Serialize) -> String {
    serde_json::to_string(value).expect("requests always serialize")
}

/// What the service speaks, to compare with [`crate::types::VERSION`].
pub async fn version() -> Answer<u32> {
    proxy()
        .await?
        .get_property("Version")
        .await
        .map_err(|error| Refused::by(&error))
}

pub async fn host() -> Answer<Host> {
    call_json("Host", &()).await
}

pub async fn machines() -> Answer<Vec<Machine>> {
    call_json("Machines", &()).await
}

pub async fn machine(id: &str) -> Answer<Machine> {
    call_json("Machine", &(id,)).await
}

/// Makes a machine and returns its id. A Luft machine is ready to start once
/// its state leaves `preparing`, which the first one of an image takes minutes for.
pub async fn create(machine: &NewMachine) -> Answer<String> {
    call("Create", &(json(machine),)).await
}

pub async fn change(id: &str, change: &Change) -> Answer {
    call("Change", &(id, json(change))).await
}

pub async fn start(id: &str) -> Answer {
    call("Start", &(id,)).await
}

/// Shuts the machine down as its power button would, or switches it off at once when `force`.
pub async fn stop(id: &str, force: bool) -> Answer {
    call("Stop", &(id, force)).await
}

pub async fn restart(id: &str) -> Answer {
    call("Restart", &(id,)).await
}

pub async fn pause(id: &str) -> Answer {
    call("Pause", &(id,)).await
}

pub async fn resume(id: &str) -> Answer {
    call("Resume", &(id,)).await
}

/// Keeps what's running on the disk and stops the machine; starting it wakes it.
pub async fn sleep(id: &str) -> Answer {
    call("Sleep", &(id,)).await
}

pub async fn delete(id: &str) -> Answer {
    call("Delete", &(id,)).await
}

pub async fn fork(id: &str, name: &str) -> Answer<String> {
    call("Fork", &(id, name)).await
}

/// Copies a machine into a new one as it was in one of its snapshots.
pub async fn fork_snapshot(id: &str, snapshot: &str, name: &str) -> Answer<String> {
    call("ForkSnapshot", &(id, snapshot, name)).await
}

/// Makes a machine an agent made your own.
pub async fn take_over(id: &str) -> Answer {
    call("TakeOver", &(id,)).await
}

pub async fn snapshot(id: &str, name: &str) -> Answer<String> {
    call("Snapshot", &(id, name)).await
}

pub async fn restore(id: &str, snapshot: &str) -> Answer {
    call("Restore", &(id, snapshot)).await
}

pub async fn delete_snapshot(id: &str, snapshot: &str) -> Answer {
    call("DeleteSnapshot", &(id, snapshot)).await
}

/// A small PNG of the screen when the snapshot was taken.
pub async fn snapshot_picture(id: &str, snapshot: &str) -> Answer<Vec<u8>> {
    call("SnapshotPicture", &(id, snapshot)).await
}

/// A PNG of the whole screen when the snapshot was taken.
pub async fn snapshot_screen(id: &str, snapshot: &str) -> Answer<Vec<u8>> {
    call("SnapshotScreen", &(id, snapshot)).await
}

/// A connection to the machine's display, to speak `org.qemu.Display1` over
/// as a peer: its screen arrives as dmabufs and its keyboard and pointer go
/// back the same way.
pub async fn open_display(id: &str) -> Answer<OwnedFd> {
    let fd: BusFd = call("OpenDisplay", &(id,)).await?;
    Ok(fd.into())
}

/// Has the service keep small pictures of running machines' screens fresh,
/// until `unwatch` or the caller leaves the bus.
pub async fn watch() -> Answer {
    call("Watch", &()).await
}

pub async fn unwatch() -> Answer {
    call("Unwatch", &()).await
}

pub async fn thumbnail(id: &str) -> Answer<Vec<u8>> {
    call("Thumbnail", &(id,)).await
}

/// The machine's screen as a PNG.
pub async fn screenshot(id: &str) -> Answer<Vec<u8>> {
    call("Screenshot", &(id,)).await
}

pub async fn type_text(id: &str, text: &str) -> Answer {
    call("Type", &(id, text)).await
}

/// Presses keys together and lets them go, such as `["ctrl", "alt", "t"]`.
pub async fn press(id: &str, keys: &[String]) -> Answer {
    call("Press", &(id, keys)).await
}

pub async fn click(id: &str, x: u32, y: u32, button: Button) -> Answer {
    call("Click", &(id, x, y, json(&button).trim_matches('"'))).await
}

pub async fn move_pointer(id: &str, x: u32, y: u32) -> Answer {
    call("Move", &(id, x, y)).await
}

/// Runs a command in the machine through its guest agent, with its output
/// going straight to `stdout` and `stderr`, and returns its exit code.
pub async fn run(
    id: &str,
    command: &Command,
    stdin: impl AsFd,
    stdout: impl AsFd,
    stderr: impl AsFd,
) -> Answer<i32> {
    call(
        "Run",
        &(
            id,
            json(command),
            Fd::from(&stdin),
            Fd::from(&stdout),
            Fd::from(&stderr),
        ),
    )
    .await
}

pub async fn copy_in(id: &str, source: impl AsFd, path: &str, mode: u32) -> Answer {
    call("CopyIn", &(id, Fd::from(&source), path, mode)).await
}

pub async fn copy_out(id: &str, path: &str, target: impl AsFd) -> Answer {
    call("CopyOut", &(id, path, Fd::from(&target))).await
}

/// Returns once the machine's guest agent answers.
pub async fn wait_ready(id: &str) -> Answer {
    call("WaitReady", &(id,)).await
}

/// The apps installed in a Windows machine.
pub async fn apps(id: &str) -> Answer<Vec<App>> {
    call_json("Apps", &(id,)).await
}

pub async fn launch(id: &str, app: &str) -> Answer {
    call("Launch", &(id, app)).await
}

/// A Windows machine's seamless windows: the stream that describes them and
/// takes input back, and the memory their pictures are drawn in.
pub async fn open_seamless(id: &str) -> Answer<(OwnedFd, OwnedFd)> {
    let (stream, memory): (BusFd, BusFd) = call("OpenSeamless", &(id,)).await?;
    Ok((stream.into(), memory.into()))
}

/// Writes a Windows machine's window events to `target` as JSON lines.
pub async fn watch_windows(id: &str, target: impl AsFd) -> Answer {
    call("WatchWindows", &(id, Fd::from(&target))).await
}

pub async fn set_activity(id: &str, activity: &str) -> Answer {
    call("SetActivity", &(id, activity)).await
}

/// Lets the program at `caller` do `action` to a machine once, as the person
/// at the screen approved. Only the desktop is answered.
pub async fn grant(caller: &str, id: &str, action: Action, detail: &str) -> Answer {
    call("Grant", &(caller, id, action.name(), detail)).await
}

/// The service's signals, as they arrive. Ends when the session bus goes.
pub async fn signals() -> Answer<impl Stream<Item = Signal>> {
    let connection = session().await.map_err(Refused::unnamed)?;
    let messages = objects::signals(connection, NAME, PATH)
        .await
        .map_err(Refused::unnamed)?;
    Ok(messages.filter_map(|message| async move {
        let message = message.ok()?;
        let header = message.header();
        match header.member().map(|member| member.as_str()) {
            Some("Changed") => {
                let (_, machine) = message.body().deserialize::<(String, String)>().ok()?;
                Some(Signal::Changed(Box::new(
                    serde_json::from_str(&machine).ok()?,
                )))
            }
            Some("Removed") => Some(Signal::Removed(message.body().deserialize().ok()?)),
            Some("ThumbnailChanged") => Some(Signal::Thumbnail(message.body().deserialize().ok()?)),
            _ => None,
        }
    }))
}
