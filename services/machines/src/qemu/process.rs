//! Starting a machine's processes and giving them their own systemd scope,
//! so they keep running when the service stops or restarts.

use std::path::Path;
use std::process::Stdio;

use anyhow::{Context, Result, bail};
use futures_util::StreamExt;
use luft_dbus_macros::introspect;
use zbus::{Connection, OwnedObjectPath, Variant as Value, proxy};

#[introspect]
#[proxy(
    interface = "org.freedesktop.systemd1.Manager",
    default_service = "org.freedesktop.systemd1",
    default_path = "/org/freedesktop/systemd1"
)]
trait Manager {
    fn start_transient_unit(
        &self,
        name: &str,
        mode: &str,
        properties: &[(&str, Value<'_>)],
        aux: &[(&str, &[(&str, Value<'_>)])],
    ) -> zbus::Result<OwnedObjectPath>;

    fn kill_unit(&self, name: &str, whom: &str, signal: i32) -> zbus::Result<()>;

    fn get_unit(&self, name: &str) -> zbus::Result<OwnedObjectPath>;

    fn subscribe(&self) -> zbus::Result<()>;

    #[zbus(signal)]
    fn unit_removed(&self, name: &str, unit: OwnedObjectPath) -> zbus::Result<()>;
}

const UNIT_GONE_WITHIN: std::time::Duration = std::time::Duration::from_secs(10);

/// Runs a program that puts itself in the background once it's ready, such
/// as QEMU with `-daemonize`, and returns once it has, with what it wrote
/// as the error when it couldn't start.
pub async fn daemonize(argv: &[String]) -> Result<()> {
    let output = tokio::process::Command::new(&argv[0])
        .args(&argv[1..])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .await
        .with_context(|| format!("{} isn't installed", argv[0]))?;
    if !output.status.success() {
        let said = String::from_utf8_lossy(&output.stderr);
        bail!(
            "{} couldn't start: {}",
            argv[0],
            said.trim().lines().last().unwrap_or("it gave no reason")
        );
    }
    Ok(())
}

pub fn unit(id: &str) -> String {
    format!("luft-machine-{id}.scope")
}

fn pid_in(file: &Path) -> Result<u32> {
    std::fs::read_to_string(file)
        .with_context(|| format!("reading {}", file.display()))?
        .trim()
        .parse()
        .context("QEMU wrote no process id")
}

/// Moves a machine's processes into `luft-machine-<id>.scope`.
pub async fn scope(connection: &Connection, id: &str, pids: &[&Path]) -> Result<()> {
    let pids = pids
        .iter()
        .map(|file| pid_in(file))
        .collect::<Result<Vec<u32>>>()?;
    ManagerProxy::new(connection)
        .await?
        .start_transient_unit(
            &unit(id),
            "fail",
            &[
                ("Description", Value::from("A Luft virtual machine")),
                ("Slice", Value::from("app.slice")),
                ("PIDs", Value::from(pids)),
                ("CollectMode", Value::from("inactive-or-failed")),
            ],
            &[],
        )
        .await
        .context("systemd didn't give the machine its own scope")?;
    Ok(())
}

/// Switches a machine off by killing its processes, for when QEMU stops answering.
pub async fn kill(connection: &Connection, id: &str) -> Result<()> {
    ManagerProxy::new(connection)
        .await?
        .kill_unit(&unit(id), "all", libc::SIGKILL)
        .await?;
    Ok(())
}

/// Waits until systemd let go of a machine's scope after its processes
/// ended, so the next start can make it again.
pub async fn gone(connection: &Connection, id: &str) -> Result<()> {
    let manager = ManagerProxy::new(connection).await?;
    let name = unit(id);
    let _ = manager.subscribe().await;
    let mut removed = manager
        .receive_unit_removed_with_args(&[(0, name.as_str())])
        .await?;
    if manager.get_unit(&name).await.is_err() {
        return Ok(());
    }
    let _ = tokio::time::timeout(UNIT_GONE_WITHIN, removed.next()).await;
    Ok(())
}
