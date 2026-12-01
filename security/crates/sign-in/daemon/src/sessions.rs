use luft_dbus_macros::introspect;
use zbus::{Connection, OwnedObjectPath, proxy};

type Listed = (String, u32, String, String, OwnedObjectPath);
type Named = (String, OwnedObjectPath);

const MANAGER_CLASSES: [&str; 4] = ["manager", "manager-early", "background", "background-light"];

#[introspect]
#[proxy(
    interface = "org.freedesktop.login1.Manager",
    default_service = "org.freedesktop.login1",
    default_path = "/org/freedesktop/login1"
)]
trait Logind {
    fn list_sessions(&self) -> zbus::Result<Vec<Listed>>;

    fn lock_session(&self, session_id: &str) -> zbus::Result<()>;

    fn terminate_session(&self, session_id: &str) -> zbus::Result<()>;

    #[zbus(name = "GetSessionByPID")]
    fn get_session_by_pid(&self, pid: u32) -> zbus::Result<OwnedObjectPath>;

    #[zbus(name = "GetUserByPID")]
    fn get_user_by_pid(&self, pid: u32) -> zbus::Result<OwnedObjectPath>;
}

#[introspect]
#[proxy(
    interface = "org.freedesktop.login1.Session",
    default_service = "org.freedesktop.login1"
)]
trait Session {
    #[zbus(property)]
    fn seat(&self) -> zbus::Result<Named>;

    #[zbus(property)]
    fn remote(&self) -> zbus::Result<bool>;

    #[zbus(property)]
    fn active(&self) -> zbus::Result<bool>;

    #[zbus(property)]
    fn class(&self) -> zbus::Result<String>;
}

#[introspect]
#[proxy(
    interface = "org.freedesktop.login1.User",
    default_service = "org.freedesktop.login1"
)]
trait User {
    #[zbus(property)]
    fn display(&self) -> zbus::Result<Named>;

    #[zbus(property)]
    fn sessions(&self) -> zbus::Result<Vec<Named>>;
}

/// Locks every session `uid` has at the computer's own screen, or with
/// `sign_out` ends them; sessions without a seat, such as the user
/// manager's, have no screen to lock.
pub async fn lock(connection: &Connection, uid: u32, sign_out: bool) -> zbus::Result<()> {
    let logind = LogindProxy::new(connection).await?;
    for (id, owner, _, seat, _) in logind.list_sessions().await? {
        if owner != uid || seat.is_empty() {
            continue;
        }
        if sign_out {
            logind.terminate_session(&id).await?;
        } else {
            logind.lock_session(&id).await?;
        }
    }
    Ok(())
}

/// Whether `uid` has a session at the computer's own screen.
pub async fn signed_in(connection: &Connection, uid: u32) -> zbus::Result<bool> {
    let sessions = LogindProxy::new(connection).await?.list_sessions().await?;
    Ok(sessions
        .iter()
        .any(|(_, owner, _, seat, _)| *owner == uid && !seat.is_empty()))
}

async fn session(
    connection: &Connection,
    path: OwnedObjectPath,
) -> zbus::Result<SessionProxy<'static>> {
    SessionProxy::builder(connection).path(path).build().await
}

/// Whether the session is on a seat, in front, and not over the network.
async fn in_front(session: &SessionProxy<'_>) -> zbus::Result<bool> {
    Ok(!session.seat().await?.0.is_empty() && !session.remote().await? && session.active().await?)
}

async fn elsewhere(session: &SessionProxy<'_>) -> zbus::Result<bool> {
    if MANAGER_CLASSES.contains(&session.class().await?.as_str()) {
        return Ok(false);
    }
    Ok(session.seat().await?.0.is_empty() || session.remote().await?)
}

/// Whether the process `pid` runs for someone sitting at the computer: in a
/// session on a seat that's in front and not remote. Programs the user
/// manager runs, such as the desktop and its terminals, belong to no
/// session; they count for the person's graphical session, the way polkit
/// counts them, but only while none of that person's sessions is remote or
/// seatless, since a program started over SSH could run there too.
pub async fn at_computer(connection: &Connection, pid: u32) -> bool {
    async fn check(connection: &Connection, pid: u32) -> zbus::Result<bool> {
        let logind = LogindProxy::new(connection).await?;
        if let Ok(path) = logind.get_session_by_pid(pid).await {
            return in_front(&session(connection, path).await?).await;
        }
        let user = UserProxy::builder(connection)
            .path(logind.get_user_by_pid(pid).await?)
            .build()
            .await?;
        for (_, path) in user.sessions().await? {
            if elsewhere(&session(connection, path).await?).await? {
                return Ok(false);
            }
        }
        let (display, path) = user.display().await?;
        Ok(!display.is_empty() && in_front(&session(connection, path).await?).await?)
    }
    check(connection, pid).await.unwrap_or(false)
}
