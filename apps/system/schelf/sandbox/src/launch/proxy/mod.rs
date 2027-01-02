mod power;
mod session;

use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

use super::folder::Folder;
use super::{BWRAP, fds};
use crate::app::Grants;
pub use power::Power;
pub use session::TALK;

const DBUS_PROXY: &str = "xdg-dbus-proxy";
const READY_FD: i32 = 3;
const SOCKET: &str = "bus";
const SYSTEM_SOCKET: &str = "system";

/// The app's filtered view of the session bus, and of the system bus when it
/// hears about power. One process filters both, so an app that has both waits
/// no longer. It runs in a sandbox of its own that carries the app's sandbox
/// info, so services that look at the process behind the connection see the
/// app, as with Flatpak.
pub struct Proxy {
    socket: PathBuf,
    system: Option<PathBuf>,
    child: Child,
    _ready: File,
}

/// The path the bus at `address` listens at, when it's at one.
fn path_of(address: &str) -> Option<PathBuf> {
    let path = address
        .split(';')
        .find_map(|part| part.strip_prefix("unix:path="))?;
    Some(PathBuf::from(path.split(',').next().unwrap_or(path)))
}

impl Proxy {
    pub fn start(folder: &Folder, info: &Path, id: &str, grants: &Grants) -> Result<Self, String> {
        let bus =
            session::bus().ok_or("The session bus isn't at a path this sandbox can reach.")?;
        let system_bus = grants.power.as_ref().zip(power::bus());
        let socket = folder.proxy().join(SOCKET);
        let (ready, proxy_end) = fds::pipe()?;
        let mut command = Command::new(BWRAP);
        command
            .args(["--unshare-all", "--die-with-parent", "--clearenv"])
            .args(["--ro-bind", "/usr", "/usr"])
            .args([
                "--symlink",
                "usr/lib",
                "/lib",
                "--symlink",
                "usr/lib64",
                "/lib64",
            ])
            .args(["--symlink", "usr/bin", "/bin"])
            .arg("--ro-bind")
            .args([&bus, &bus])
            .arg("--bind")
            .args([folder.proxy(), folder.proxy()])
            .arg("--ro-bind")
            .arg(info)
            .arg("/.flatpak-info");
        if let Some((_, bus)) = &system_bus {
            command.arg("--ro-bind-try").args([bus, bus]);
        }
        command
            .args(["--", DBUS_PROXY, &format!("--fd={READY_FD}")])
            .arg(format!("unix:path={}", bus.display()))
            .arg(&socket)
            .args(session::rules(id, &grants.bus, &grants.own));
        let system = system_bus.map(|(power, bus)| {
            let socket = folder.proxy().join(SYSTEM_SOCKET);
            command
                .arg(format!("unix:path={}", bus.display()))
                .arg(&socket)
                .args(power.rules());
            socket
        });
        command.stdin(Stdio::null());
        fds::pass(&mut command, &proxy_end, READY_FD);
        let child = command
            .spawn()
            .map_err(|error| format!("{BWRAP}: {error}"))?;
        drop(proxy_end);
        let mut ready = File::from(ready);
        let mut byte = [0];
        if ready.read(&mut byte).map_err(|error| error.to_string())? != 1 {
            return Err("The app's view of the bus couldn't be set up.".into());
        }
        Ok(Self {
            socket,
            system,
            child,
            _ready: ready,
        })
    }

    pub fn socket(&self) -> &Path {
        &self.socket
    }

    /// Where the app reaches the system bus, when it hears about power.
    pub fn system(&self) -> Option<&Path> {
        self.system.as_deref()
    }
}

impl Drop for Proxy {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
