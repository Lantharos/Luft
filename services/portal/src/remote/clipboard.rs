use std::collections::HashMap;
use std::os::fd::OwnedFd;
use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::board::{Board, Change};
use crate::capture::session::Sessions;
use crate::portal::{PATH, Results, option, register, unknown};

const CLIPBOARD: &str = "org.freedesktop.impl.portal.Clipboard";
const VERSION: u32 = 1;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Clipboard">
  <method name="RequestClipboard">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/>
  </method>
  <method name="SetSelection">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/>
  </method>
  <method name="SelectionWrite">
    <arg type="o" direction="in"/><arg type="u" direction="in"/>
    <arg type="h" direction="out"/>
  </method>
  <method name="SelectionWriteDone">
    <arg type="o" direction="in"/><arg type="u" direction="in"/><arg type="b" direction="in"/>
  </method>
  <method name="SelectionRead">
    <arg type="o" direction="in"/><arg type="s" direction="in"/>
    <arg type="h" direction="out"/>
  </method>
  <signal name="SelectionOwnerChanged">
    <arg type="o"/><arg type="a{sv}"/>
  </signal>
  <signal name="SelectionTransfer">
    <arg type="o"/><arg type="s"/><arg type="u"/>
  </signal>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

type Handle = glib::variant::ObjectPath;

pub struct Clipboard {
    board: Board,
    transfers: HashMap<u32, OwnedFd>,
    serial: u32,
}

impl Clipboard {
    pub fn connect(
        connection: &gio::DBusConnection,
        sessions: &Sessions,
        handle: &str,
    ) -> anyhow::Result<Self> {
        let connection = connection.clone();
        let sessions = Rc::downgrade(sessions);
        let handle = handle.to_owned();
        let board = Board::connect(move |change| match change {
            Change::Owner { mime_types, ours } => {
                let options = Results::from([
                    ("mime_types".into(), mime_types.to_variant()),
                    ("session_is_owner".into(), ours.to_variant()),
                ]);
                signal(
                    &connection,
                    "SelectionOwnerChanged",
                    (as_path(&handle), options),
                );
            }
            Change::Transfer { mime_type, fd } => {
                let Some(sessions) = sessions.upgrade() else {
                    return;
                };
                let mut sessions = sessions.borrow_mut();
                let Some(clipboard) = sessions
                    .get_mut(&handle)
                    .and_then(|session| session.remote.as_mut()?.clipboard.as_mut())
                else {
                    return;
                };
                clipboard.serial = clipboard.serial.wrapping_add(1);
                clipboard.transfers.insert(clipboard.serial, fd);
                let serial = clipboard.serial;
                drop(sessions);
                signal(
                    &connection,
                    "SelectionTransfer",
                    (as_path(&handle), mime_type, serial),
                );
            }
        })?;
        Ok(Self {
            board,
            transfers: HashMap::new(),
            serial: 0,
        })
    }
}

fn as_path(handle: &str) -> Handle {
    Handle::try_from(handle).expect("session handles are object paths")
}

fn signal(connection: &gio::DBusConnection, name: &str, arguments: impl ToVariant) {
    if let Err(error) =
        connection.emit_signal(None, PATH, CLIPBOARD, name, Some(&arguments.to_variant()))
    {
        eprintln!("luft-portal: couldn't announce {name}: {error}");
    }
}

pub struct ClipboardPortal {
    connection: gio::DBusConnection,
    sessions: Sessions,
}

impl ClipboardPortal {
    pub fn new(connection: gio::DBusConnection, sessions: Sessions) -> Rc<Self> {
        Rc::new(Self {
            connection,
            sessions,
        })
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            CLIPBOARD,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[("version", VERSION)],
        )
    }

    fn call(&self, method: &str, parameters: &Variant, invocation: gio::DBusMethodInvocation) {
        let Some(handle) = parameters
            .try_child_value(0)
            .and_then(|value| value.get::<Handle>())
        else {
            return unknown(invocation, method);
        };
        let mut sessions = self.sessions.borrow_mut();
        let Some(remote) = sessions
            .get_mut(handle.as_str())
            .and_then(|session| session.remote.as_mut())
        else {
            return failed(invocation, "the session isn't a remote desktop session");
        };
        if method == "RequestClipboard" {
            remote.clipboard_requested = true;
            return invocation.return_value(None);
        }
        let Some(clipboard) = remote.clipboard.as_mut() else {
            return failed(invocation, "the session doesn't share the clipboard");
        };
        match method {
            "SetSelection" => {
                let options = parameters
                    .child_value(1)
                    .get::<Results>()
                    .unwrap_or_default();
                let mime_types = option::<Vec<String>>(&options, "mime_types").unwrap_or_default();
                clipboard.board.set_selection(&mime_types);
                invocation.return_value(None);
            }
            "SelectionWrite" => match parameters.get::<(Handle, u32)>() {
                Some((_, serial)) => match clipboard.transfers.remove(&serial) {
                    Some(fd) => reply_with_fd(invocation, fd),
                    None => failed(invocation, "nothing waits for that transfer"),
                },
                None => unknown(invocation, method),
            },
            "SelectionWriteDone" => match parameters.get::<(Handle, u32, bool)>() {
                Some((_, serial, _)) => {
                    clipboard.transfers.remove(&serial);
                    invocation.return_value(None);
                }
                None => unknown(invocation, method),
            },
            "SelectionRead" => match parameters.get::<(Handle, String)>() {
                Some((_, mime_type)) => match clipboard.board.read(&mime_type) {
                    Ok(fd) => reply_with_fd(invocation, fd),
                    Err(error) => failed(invocation, &error.to_string()),
                },
                None => unknown(invocation, method),
            },
            _ => unknown(invocation, method),
        }
    }
}

fn reply_with_fd(invocation: gio::DBusMethodInvocation, fd: OwnedFd) {
    let fds = gio::UnixFDList::from_array([fd]);
    let reply = (glib::variant::Handle(0),).to_variant();
    invocation.return_value_with_unix_fd_list(Some(&reply), Some(&fds));
}

fn failed(invocation: gio::DBusMethodInvocation, message: &str) {
    invocation.return_dbus_error("org.freedesktop.DBus.Error.Failed", message);
}
