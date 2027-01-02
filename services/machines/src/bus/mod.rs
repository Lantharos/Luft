//! `com.lantharos.Machines1`. zbus wants each interface in one block, so
//! its methods hand the work to the modules beside this one.

mod agent;
mod caller;
mod machines;
mod managing;
mod screen;

pub use machines::Machines;

use luft_dbus_macros::introspect;
use luft_machines::types::VERSION;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, OwnedFd as BusFd, interface};

use crate::error::Error;
use crate::hub::{SCREEN, THUMBNAIL};

pub const NAME: &str = "com.lantharos.Machines1";
pub const PATH: &str = "/com/lantharos/Machines1";

#[introspect]
#[interface(name = "com.lantharos.Machines1")]
impl Machines {
    /// What the service and an app that comes on its own have to agree on.
    #[zbus(property(emits_changed_signal = "const"))]
    fn version(&self) -> u32 {
        VERSION
    }

    /// What this computer can give a machine.
    async fn host(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        managing::host(self, connection, &header).await
    }

    async fn machines(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        managing::machines(self, connection, &header).await
    }

    async fn machine(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<String, Error> {
        managing::machine(self, connection, &header, id).await
    }

    async fn create(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        machine: String,
    ) -> Result<String, Error> {
        managing::create(self, connection, &header, machine).await
    }

    async fn change(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        change: String,
    ) -> Result<(), Error> {
        managing::change(self, connection, &header, id, change).await
    }

    async fn start(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::start(self, connection, &header, id).await
    }

    async fn stop(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        force: bool,
    ) -> Result<(), Error> {
        managing::stop(self, connection, &header, id, force).await
    }

    async fn restart(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::restart(self, connection, &header, id).await
    }

    async fn pause(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::pause(self, connection, &header, id).await
    }

    async fn resume(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::resume(self, connection, &header, id).await
    }

    async fn sleep(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::sleep(self, connection, &header, id).await
    }

    async fn delete(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::delete(self, connection, &header, id).await
    }

    async fn fork(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        name: String,
    ) -> Result<String, Error> {
        managing::fork(self, connection, &header, id, None, name).await
    }

    async fn fork_snapshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
        name: String,
    ) -> Result<String, Error> {
        managing::fork(self, connection, &header, id, Some(snapshot), name).await
    }

    async fn take_over(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        managing::take_over(self, connection, &header, id).await
    }

    async fn snapshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        name: String,
    ) -> Result<String, Error> {
        managing::snapshot(self, connection, &header, id, name).await
    }

    async fn restore(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<(), Error> {
        managing::restore(self, connection, &header, id, snapshot).await
    }

    async fn delete_snapshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<(), Error> {
        managing::delete_snapshot(self, connection, &header, id, snapshot).await
    }

    async fn snapshot_picture(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<Vec<u8>, Error> {
        managing::snapshot_picture(self, connection, &header, id, snapshot, THUMBNAIL).await
    }

    async fn snapshot_screen(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        snapshot: String,
    ) -> Result<Vec<u8>, Error> {
        managing::snapshot_picture(self, connection, &header, id, snapshot, SCREEN).await
    }

    /// A peer connection to the machine's `org.qemu.Display1`.
    async fn open_display(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<BusFd, Error> {
        screen::open_display(self, connection, &header, id).await
    }

    async fn watch(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        screen::watch(self, connection, &header).await
    }

    async fn unwatch(&self, #[zbus(header)] header: Header<'_>) {
        screen::unwatch(self, &header).await
    }

    async fn thumbnail(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<Vec<u8>, Error> {
        screen::thumbnail(self, connection, &header, id).await
    }

    async fn screenshot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<Vec<u8>, Error> {
        screen::screenshot(self, connection, &header, id).await
    }

    #[zbus(name = "Type")]
    async fn type_text(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        text: String,
    ) -> Result<(), Error> {
        screen::type_text(self, connection, &header, id, text).await
    }

    async fn press(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        keys: Vec<String>,
    ) -> Result<(), Error> {
        screen::press(self, connection, &header, id, keys).await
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
        screen::click(self, connection, &header, id, x, y, button).await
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
        screen::move_pointer(self, connection, &header, id, x, y).await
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
        agent::run(
            self, connection, &header, id, command, stdin, stdout, stderr,
        )
        .await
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
        agent::copy_in(self, connection, &header, id, source, path, mode).await
    }

    async fn copy_out(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        path: String,
        target: BusFd,
    ) -> Result<(), Error> {
        agent::copy_out(self, connection, &header, id, path, target).await
    }

    async fn wait_ready(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        agent::wait_ready(self, connection, &header, id).await
    }

    /// The apps installed in a Windows machine as a JSON list.
    async fn apps(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<String, Error> {
        agent::apps(self, connection, &header, id).await
    }

    async fn launch(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        app: String,
    ) -> Result<(), Error> {
        agent::launch(self, connection, &header, id, app).await
    }

    /// Streams a Windows machine's window events into `target`.
    async fn watch_windows(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        target: BusFd,
    ) -> Result<(), Error> {
        agent::watch_windows(self, connection, &header, id, target).await
    }

    async fn open_seamless(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(BusFd, BusFd), Error> {
        agent::open_seamless(self, connection, &header, id).await
    }

    async fn set_activity(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        activity: String,
    ) -> Result<(), Error> {
        agent::set_activity(self, connection, &header, id, activity).await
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
        managing::grant(self, connection, &header, caller, id, action, detail).await
    }

    #[zbus(signal)]
    pub async fn changed(emitter: &SignalEmitter<'_>, id: &str, machine: &str) -> zbus::Result<()>;

    #[zbus(signal)]
    pub async fn removed(emitter: &SignalEmitter<'_>, id: &str) -> zbus::Result<()>;

    #[zbus(signal)]
    pub async fn thumbnail_changed(emitter: &SignalEmitter<'_>, id: &str) -> zbus::Result<()>;
}
