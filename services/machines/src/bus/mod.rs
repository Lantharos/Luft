mod caller;

use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::net::UnixStream;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use luft_dbus::idle::Idle;
use luft_dbus_macros::introspect;
use luft_machines::types::{Action, Button, Change, Command, NewMachine, Origin};
use serde_json::json;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, OwnedFd as BusFd, interface};

use crate::error::{Error, invalid, not_now};
use crate::guest;
use crate::hub::{Hub, lifecycle, saving, thumbnails};
use crate::qemu::input;
use crate::qemu::run::Run;

pub const NAME: &str = "com.lantharos.Machines1";
pub const PATH: &str = "/com/lantharos/Machines1";

fn json<T: serde::Serialize>(value: &T) -> String {
    serde_json::to_string(value).expect("bus answers always serialize")
}

fn parse<T: for<'de> serde::Deserialize<'de>>(text: &str) -> Result<T, Error> {
    serde_json::from_str(text)
        .map_err(|_| Error::Invalid("That request couldn't be read.".to_owned()))
}

fn file(fd: BusFd) -> tokio::fs::File {
    tokio::fs::File::from_std(std::fs::File::from(OwnedFd::from(fd)))
}

pub struct Machines {
    hub: Arc<Hub>,
    idle: Arc<Idle>,
    displays: AtomicU64,
}

impl Machines {
    pub fn new(hub: Arc<Hub>, idle: Arc<Idle>) -> Self {
        Self {
            hub,
            idle,
            displays: AtomicU64::new(0),
        }
    }

    async fn allowed(
        &self,
        connection: &Connection,
        header: &Header<'_>,
        id: &str,
        action: Action,
        detail: &str,
    ) -> Result<caller::Caller, Error> {
        let caller = caller::of(connection, header).await?;
        caller.allow(&self.hub, id, action, detail)?;
        Ok(caller)
    }

    fn running(&self, id: &str) -> Result<Arc<Run>, Error> {
        Ok(self
            .hub
            .run(id)?
            .ok_or_else(|| not_now("The machine isn't running."))?)
    }

    async fn activity<T>(&self, id: &str, doing: String, work: impl Future<Output = T>) -> T {
        self.hub
            .update(id, |entry| entry.activity = Some(doing.clone()))
            .await;
        let done = work.await;
        self.hub
            .update(id, |entry| {
                if entry.activity.as_ref() == Some(&doing) {
                    entry.activity = None;
                }
            })
            .await;
        done
    }
}

#[introspect]
#[interface(name = "com.lantharos.Machines1")]
impl Machines {
    async fn machines(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        let machines: Vec<_> = self
            .hub
            .ids()
            .iter()
            .filter_map(|id| self.hub.view(id).ok())
            .collect();
        Ok(json(&machines))
    }

    async fn machine(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<String, Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        Ok(json(&self.hub.view(&id)?))
    }

    async fn create(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        machine: String,
    ) -> Result<String, Error> {
        let _held = self.idle.hold();
        let caller = caller::of(connection, &header).await?;
        let mut new: NewMachine = parse(&machine)?;
        let origin = caller.origin(new.agent.take());
        Ok(lifecycle::create(&self.hub, new, origin).await?)
    }

    async fn change(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        change: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Change, "")
            .await?;
        Ok(lifecycle::change(&self.hub, &id, parse::<Change>(&change)?).await?)
    }

    async fn start(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        Ok(lifecycle::start(&self.hub, &id).await?)
    }

    async fn stop(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        force: bool,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Stop, "")
            .await?;
        Ok(lifecycle::stop(&self.hub, &id, force).await?)
    }

    async fn restart(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Stop, "")
            .await?;
        Ok(lifecycle::restart(&self.hub, &id).await?)
    }

    async fn pause(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Stop, "")
            .await?;
        Ok(lifecycle::pause(&self.hub, &id).await?)
    }

    async fn resume(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        Ok(lifecycle::resume(&self.hub, &id).await?)
    }

    async fn sleep(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Stop, "")
            .await?;
        Ok(saving::sleep(&self.hub, &id).await?)
    }

    async fn delete(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Delete, "")
            .await?;
        Ok(lifecycle::delete(&self.hub, &id).await?)
    }

    async fn fork(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        name: String,
    ) -> Result<String, Error> {
        let _held = self.idle.hold();
        let caller = self
            .allowed(connection, &header, &id, Action::Run, "")
            .await?;
        let origin = match (caller.is_trusted(), self.hub.config(&id)?.origin) {
            (true, _) => Origin::You,
            (false, agent @ Origin::Agent { .. }) => agent,
            (false, Origin::You) => caller.origin(None),
        };
        Ok(saving::fork(&self.hub, &id, &name, origin).await?)
    }

    async fn take_over(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        if !caller::of(connection, &header).await?.is_trusted() {
            return Err(Error::NotAuthorized(
                "Only Terrarium can take a machine over.".to_owned(),
            ));
        }
        Ok(lifecycle::take_over(&self.hub, &id).await?)
    }

    async fn snapshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        name: String,
    ) -> Result<String, Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        Ok(saving::snapshot(&self.hub, &id, &name).await?)
    }

    async fn restore(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Restore, "")
            .await?;
        Ok(saving::restore(&self.hub, &id, &snapshot).await?)
    }

    async fn delete_snapshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Delete, "")
            .await?;
        Ok(saving::delete_snapshot(&self.hub, &id, &snapshot).await?)
    }

    async fn snapshot_picture(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<Vec<u8>, Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        Ok(saving::snapshot_picture(&self.hub, &id, &snapshot)?)
    }

    /// A peer connection to the machine's `org.qemu.Display1`.
    async fn open_display(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<BusFd, Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let run = self.running(&id)?;
        let (ours, theirs) = UnixStream::pair().map_err(anyhow::Error::from)?;
        let name = format!("display-{}", self.displays.fetch_add(1, Ordering::Relaxed));
        run.qmp.give_fd(&name, ours.as_fd()).await?;
        run.qmp
            .call(
                "add_client",
                json!({ "protocol": "@dbus-display", "fdname": name }),
            )
            .await?;
        Ok(BusFd::from(OwnedFd::from(theirs)))
    }

    async fn watch(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        caller::of(connection, &header).await?;
        let sender = header.sender().map(ToString::to_string).unwrap_or_default();
        Ok(thumbnails::watch(&self.hub, sender).await?)
    }

    async fn unwatch(&self, #[zbus(header)] header: Header<'_>) {
        let sender = header.sender().map(ToString::to_string).unwrap_or_default();
        self.hub.thumbnails.unwatch(&sender);
        self.hub.quiet.notify_waiters();
    }

    async fn thumbnail(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<Vec<u8>, Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        Ok(self.hub.thumbnails.get(&self.hub, &id).unwrap_or_default())
    }

    async fn screenshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<Vec<u8>, Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        Ok(self.running(&id)?.screenshot().await?)
    }

    #[zbus(name = "Type")]
    async fn type_text(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        text: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let run = self.running(&id)?;
        for batch in input::typing(&text) {
            run.input(batch).await?;
        }
        Ok(())
    }

    async fn press(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        keys: Vec<String>,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let codes = keys
            .iter()
            .map(|key| {
                input::named(key).ok_or_else(|| invalid(format!("There's no key called {key}.")))
            })
            .collect::<anyhow::Result<Vec<String>>>()?;
        let run = self.running(&id)?;
        let (down, up) = input::chord(&codes);
        run.input(down).await?;
        run.input(up).await?;
        Ok(())
    }

    async fn click(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        x: u32,
        y: u32,
        button: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let button: Button = parse(&format!("\"{button}\""))?;
        let name = match button {
            Button::Left => "left",
            Button::Middle => "middle",
            Button::Right => "right",
        };
        let run = self.running(&id)?;
        let screen = run.screen().await?;
        let mut events = input::pointer(x, y, screen.width, screen.height);
        events.push(input::button(name, true));
        run.input(events).await?;
        run.input(vec![input::button(name, false)]).await?;
        Ok(())
    }

    #[zbus(name = "Move")]
    async fn move_pointer(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        x: u32,
        y: u32,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let run = self.running(&id)?;
        let screen = run.screen().await?;
        Ok(run
            .input(input::pointer(x, y, screen.width, screen.height))
            .await?)
    }

    /// Runs a command through the guest agent and returns its exit code.
    #[allow(clippy::too_many_arguments)]
    async fn run(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        command: String,
        stdin: BusFd,
        stdout: BusFd,
        stderr: BusFd,
    ) -> Result<i32, Error> {
        let _held = self.idle.hold();
        let command: Command = parse(&command)?;
        self.allowed(connection, &header, &id, Action::Run, &command.line())
            .await?;
        let run = self.running(&id)?;
        let line = command.line();
        let work = guest::run(&run, command, file(stdin), file(stdout), file(stderr));
        Ok(self.activity(&id, line, work).await?)
    }

    async fn copy_in(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        source: BusFd,
        path: String,
        mode: u32,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Run, &path)
            .await?;
        let run = self.running(&id)?;
        Ok(guest::copy_in(&run, file(source), path, mode).await?)
    }

    async fn copy_out(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        path: String,
        target: BusFd,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Run, &path)
            .await?;
        let run = self.running(&id)?;
        Ok(guest::copy_out(&run, path, file(target)).await?)
    }

    async fn wait_ready(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        caller::of(connection, &header).await?;
        Ok(self.running(&id)?.wait_ready().await?)
    }

    async fn set_activity(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        activity: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        self.allowed(connection, &header, &id, Action::Drive, "")
            .await?;
        let activity = Some(activity.trim().to_owned()).filter(|activity| !activity.is_empty());
        self.hub
            .update(&id, |entry| entry.activity = activity)
            .await;
        Ok(())
    }

    /// Lets `caller` do `action` to a machine once. Only the desktop is
    /// answered, after the person at the screen approved it.
    async fn grant(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        caller: String,
        id: String,
        action: String,
        detail: String,
    ) -> Result<(), Error> {
        let _held = self.idle.hold();
        if !caller::is_desktop(connection, &header).await {
            return Err(Error::NotAuthorized(
                "Only the desktop can approve what an agent does.".to_owned(),
            ));
        }
        let action =
            Action::from_name(&action).ok_or_else(|| invalid("There's no such action."))?;
        self.hub.config(&id)?;
        self.hub.grants.allow(&caller, &id, action, &detail);
        Ok(())
    }

    #[zbus(signal)]
    pub async fn changed(emitter: &SignalEmitter<'_>, id: &str, machine: &str) -> zbus::Result<()>;

    #[zbus(signal)]
    pub async fn removed(emitter: &SignalEmitter<'_>, id: &str) -> zbus::Result<()>;

    #[zbus(signal)]
    pub async fn thumbnail_changed(emitter: &SignalEmitter<'_>, id: &str) -> zbus::Result<()>;
}
