use std::os::fd::OwnedFd;

use gio::glib::VariantTy;
use gio::prelude::*;

pub const SESSION_MANAGER: &str = "org.gnome.SessionManager";
pub const SESSION_MANAGER_PATH: &str = "/org/gnome/SessionManager";
const SUSPEND: u32 = 4;
const LOGIND: &str = "org.freedesktop.login1";
const LOGIND_PATH: &str = "/org/freedesktop/login1";
const LOGIND_MANAGER: &str = "org.freedesktop.login1.Manager";

pub struct Hold {
    connection: gio::DBusConnection,
    cookie: Option<u32>,
    _sleep: Option<OwnedFd>,
}

impl Hold {
    pub async fn take(
        connection: &gio::DBusConnection,
        app_id: &str,
        reason: &str,
        flags: u32,
    ) -> Self {
        let cookie = forward(connection, app_id, reason, flags)
            .await
            .inspect_err(|error| {
                eprintln!("luft-portal: couldn't inhibit the session for {app_id}: {error}")
            })
            .ok();
        let sleep = if flags & SUSPEND == 0 {
            None
        } else {
            block_sleep(app_id, reason)
                .await
                .inspect_err(|error| {
                    eprintln!("luft-portal: couldn't hold off sleep for {app_id}: {error}")
                })
                .ok()
        };
        Self {
            connection: connection.clone(),
            cookie,
            _sleep: sleep,
        }
    }
}

impl Drop for Hold {
    fn drop(&mut self) {
        let Some(cookie) = self.cookie else {
            return;
        };
        self.connection.call(
            Some(SESSION_MANAGER),
            SESSION_MANAGER_PATH,
            SESSION_MANAGER,
            "Uninhibit",
            Some(&(cookie,).to_variant()),
            None,
            gio::DBusCallFlags::NO_AUTO_START,
            -1,
            gio::Cancellable::NONE,
            move |reply| {
                if let Err(error) = reply {
                    eprintln!("luft-portal: couldn't end inhibition {cookie}: {error}");
                }
            },
        );
    }
}

async fn forward(
    connection: &gio::DBusConnection,
    app_id: &str,
    reason: &str,
    flags: u32,
) -> anyhow::Result<u32> {
    let reply = connection
        .call_future(
            Some(SESSION_MANAGER),
            SESSION_MANAGER_PATH,
            SESSION_MANAGER,
            "Inhibit",
            Some(&(app_id, 0u32, reason, flags).to_variant()),
            Some(VariantTy::new("(u)")?),
            gio::DBusCallFlags::NONE,
            -1,
        )
        .await?;
    let (cookie,) = reply.get::<(u32,)>().expect("the reply type was checked");
    Ok(cookie)
}

async fn block_sleep(app_id: &str, reason: &str) -> anyhow::Result<OwnedFd> {
    let system = gio::bus_get_future(gio::BusType::System).await?;
    let (reply, fds) = system
        .call_with_unix_fd_list_future(
            Some(LOGIND),
            LOGIND_PATH,
            LOGIND_MANAGER,
            "Inhibit",
            Some(&("sleep", app_id, reason, "block").to_variant()),
            Some(VariantTy::new("(h)")?),
            gio::DBusCallFlags::NONE,
            -1,
            gio::UnixFDList::NONE,
        )
        .await?;
    let (handle,) = reply
        .get::<(gio::glib::variant::Handle,)>()
        .expect("the reply type was checked");
    let fds = fds.expect("logind sends the lock with its reply");
    Ok(fds.get(handle.0)?)
}
