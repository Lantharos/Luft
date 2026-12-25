//! Starting a machine's processes and giving them their own systemd scope,
//! so they keep running when the service stops or restarts.

use std::path::Path;
use std::process::Stdio;

use anyhow::{Context, Result, bail};
use futures_util::StreamExt;
use rustix::process::{Pid, Signal, kill_process};
use zbus::{Connection, Variant as Value};

use crate::systemd::ManagerProxy;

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
        .context("The program wrote no process id")
}

/// Ends a program that wrote its process id to `file`, if it did.
pub fn terminate(file: &Path) {
    if let Some(pid) = pid_in(file).ok().and_then(|pid| Pid::from_raw(pid as i32)) {
        let _ = kill_process(pid, Signal::TERM);
    }
}

/// What a machine's scope lets it take from the computer.
pub struct Share {
    pub accelerated: bool,
    /// The most processor time, in whole processors.
    pub processors: Option<u32>,
    /// Whether its memory may never be swapped out.
    pub resident: bool,
}

/// Processor time against the desktop's: a fifth of an app's, so whatever
/// you're doing comes first and the machine gets the rest.
const WEIGHT: u32 = 20;
const QUOTA_PERIOD_USEC: u64 = 1_000_000;

fn quota(processors: Option<u32>) -> u64 {
    processors.map_or(u64::MAX, |processors| {
        u64::from(processors) * QUOTA_PERIOD_USEC
    })
}

/// Starts a program that puts itself in the background, such as QEMU with
/// `-daemonize`, inside `luft-machine-<id>.scope` from its first page on,
/// so all the memory it takes counts against the machine. The scope outlives
/// the service, also when the session ends and both have to stop.
pub async fn daemonize_in_scope(id: &str, share: &Share, argv: &[String]) -> Result<()> {
    let mut command: Vec<String> = [
        "systemd-run",
        "--user",
        "--scope",
        "--quiet",
        "--collect",
        "--slice=app.slice",
        "--description=A Luft virtual machine",
        "--property=Delegate=yes",
        "--property=Before=luft-machines.service",
    ]
    .map(str::to_owned)
    .into();
    command.push(format!("--unit={}", unit(id)));
    command.push(format!("--property=CPUWeight={WEIGHT}"));
    if let Some(processors) = share.processors {
        command.push(format!("--property=CPUQuota={}%", processors * 100));
    }
    if share.resident {
        command.push("--property=MemorySwapMax=0".to_owned());
    }
    if share.accelerated {
        command.push("--setenv=VK_LOADER_DRIVERS_DISABLE=*lvp*".to_owned());
    }
    command.push("--".to_owned());
    command.extend(argv.iter().cloned());
    daemonize(&command).await
}

/// Moves processes started before the machine's scope, such as its swtpm, into it.
pub async fn join(connection: &Connection, id: &str, pids: &[&Path]) -> Result<()> {
    let pids = pids
        .iter()
        .map(|file| pid_in(file))
        .collect::<Result<Vec<u32>>>()?;
    ManagerProxy::new(connection)
        .await?
        .attach_processes_to_unit(&unit(id), "", &pids)
        .await
        .context("systemd didn't move the machine's processes into its scope")?;
    Ok(())
}

/// Changes how much processor time a running machine gets.
pub async fn limit_processors(
    connection: &Connection,
    id: &str,
    processors: Option<u32>,
) -> Result<()> {
    ManagerProxy::new(connection)
        .await?
        .set_unit_properties(
            &unit(id),
            true,
            &[("CPUQuotaPerSecUSec", Value::from(quota(processors)))],
        )
        .await?;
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
