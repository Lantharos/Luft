//! A running QEMU: started in its own scope, talked to over QMP, and
//! followed through the events it sends, so nothing here asks twice.

use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;

use anyhow::{Context, Result, anyhow, bail};
use luft_machines::guest::SMBIOS_TOKEN;
use luft_machines::types::{Graphics, Kind};
use rand::RngExt;
use serde_json::{Value, json};
use tokio::sync::{mpsc, watch};
use zbus::Connection;

use super::args::{self, Launch};
use super::balloon::Report;
use super::process::{self, Share};
use super::qmp::{Event, Qmp};
use super::screen::{self, Screen};
use super::setup::Setup;
use crate::config::write_atomically;

const READY: &str = "ready";
const SETUP: &str = "setup.toml";
const UNLIMITED: i64 = i64::MAX;
const MULTIFD_CHANNELS: u32 = 4;

/// How a machine's memory is saved: all of it, laid out at fixed places so
/// several threads write and read it at once, or only what isn't the
/// template's file it was mapped from.
#[derive(Clone, Copy)]
pub enum Saving {
    Everything,
    AllButTemplate,
}

pub struct Run {
    pub qmp: Qmp,
    pub dir: PathBuf,
    pub cid: u32,
    pub token: String,
    pub setup: Setup,
    pub ready: watch::Sender<bool>,
    pub paused: watch::Sender<bool>,
    /// It stands still for the moment a snapshot takes, which doesn't count as paused.
    pub held: AtomicBool,
    pub alive: watch::Sender<bool>,
    pub settled: watch::Sender<bool>,
    /// Set when someone asks to switch the machine off without waiting.
    pub turn_off: watch::Sender<bool>,
    /// What Windows last said of its memory, through Hyper-V's dynamic memory.
    pub memory: watch::Sender<Option<Report>>,
    displays: AtomicU64,
    dumps: AtomicU64,
    /// The screen's size in the last picture taken of it.
    size: Mutex<Option<(u32, u32)>>,
    migration: watch::Sender<String>,
}

pub fn token() -> String {
    let bytes: [u8; 32] = rand::rng().random();
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn cid() -> u32 {
    rand::rng().random_range(1000..0x7fff_ffff)
}

fn qmp_socket(dir: &Path) -> PathBuf {
    dir.join("qmp.sock")
}

impl Run {
    /// Starts QEMU for `launch` (its `cid` is picked here) and, before it,
    /// the swtpm a Windows machine needs, then moves both into the
    /// machine's scope. The guest agent checks requests by `token`.
    pub async fn launch(
        bus: &Connection,
        id: &str,
        mut launch: Launch<'_>,
        token: String,
    ) -> Result<std::sync::Arc<Self>> {
        let dir = launch.run.to_path_buf();
        write_atomically(&dir.join("token"), token.as_bytes())?;
        launch.setup.save(&dir.join(SETUP))?;
        if launch.config.kind == Kind::Windows {
            write_atomically(
                &dir.join("oem"),
                format!("{SMBIOS_TOKEN}{token}").as_bytes(),
            )?;
        }
        let swtpm_pid = dir.join("tpm.pid");
        if let Some(state) = launch.tpm {
            std::fs::create_dir_all(state)?;
            let mut swtpm = args::swtpm(state, &dir);
            swtpm.extend(["--pid".to_owned(), format!("file={}", swtpm_pid.display())]);
            process::daemonize(&swtpm).await?;
        }
        let share = Share {
            accelerated: launch.setup.graphics == Graphics::Accelerated,
            processors: launch.config.limits.processors,
            resident: launch.setup.reserved,
        };
        let mut attempts = 0;
        loop {
            launch.cid = cid();
            match process::daemonize_in_scope(id, &share, &args::qemu(&launch)).await {
                Ok(()) => break,
                Err(error) if attempts < 3 && error.to_string().contains("guest cid") => {
                    attempts += 1
                }
                Err(error) => {
                    process::terminate(&swtpm_pid);
                    return Err(error);
                }
            }
        }
        let connected = async {
            write_atomically(&dir.join("cid"), launch.cid.to_string().as_bytes())?;
            if launch.tpm.is_some() {
                process::join(bus, id, &[&swtpm_pid]).await?;
            }
            Self::connect(dir.clone(), launch.cid, token, launch.setup.clone(), false).await
        }
        .await;
        if connected.is_err() {
            process::terminate(&swtpm_pid);
            let _ = process::kill(bus, id).await;
            let _ = process::gone(bus, id).await;
        }
        connected
    }

    /// Takes up a machine that kept running while the service was away.
    pub async fn attach(dir: &Path) -> Result<std::sync::Arc<Self>> {
        let read = |name: &str| {
            std::fs::read_to_string(dir.join(name)).with_context(|| format!("reading {name}"))
        };
        let cid = read("cid")?.trim().parse()?;
        let token = read("token")?.trim().to_owned();
        let setup = Setup::load(&dir.join(SETUP))?;
        let ready = dir.join(READY).exists();
        let run = Self::connect(dir.to_path_buf(), cid, token, setup, ready).await?;
        let status = run.qmp.call("query-status", json!({})).await?;
        run.paused
            .send_replace(status["running"] != Value::Bool(true));
        Ok(run)
    }

    async fn connect(
        dir: PathBuf,
        cid: u32,
        token: String,
        setup: Setup,
        ready: bool,
    ) -> Result<std::sync::Arc<Self>> {
        let (events, received) = mpsc::unbounded_channel();
        let qmp = Qmp::connect(&qmp_socket(&dir), events).await?;
        let run = std::sync::Arc::new(Self {
            qmp,
            dir,
            cid,
            token,
            setup,
            ready: watch::Sender::new(ready),
            paused: watch::Sender::new(false),
            held: AtomicBool::new(false),
            alive: watch::Sender::new(true),
            settled: watch::Sender::new(false),
            turn_off: watch::Sender::new(false),
            memory: watch::Sender::new(None),
            displays: AtomicU64::new(0),
            dumps: AtomicU64::new(0),
            size: Mutex::default(),
            migration: watch::Sender::new(String::new()),
        });
        tokio::spawn(follow(run.clone(), received));
        Ok(run)
    }

    /// Notes that the guest agent answers, also for a service that takes the
    /// machine up later.
    pub fn mark_ready(&self) {
        let _ = std::fs::write(self.dir.join(READY), b"");
        self.ready.send_replace(true);
    }

    /// Waits until the machine ended and the service tidied up after it.
    pub async fn wait_exit(&self, limit: Duration) -> bool {
        let mut settled = self.settled.subscribe();
        tokio::time::timeout(limit, settled.wait_for(|settled| *settled))
            .await
            .is_ok()
    }

    pub async fn wait_ready(&self) -> Result<()> {
        let mut ready = self.ready.subscribe();
        let mut alive = self.alive.subscribe();
        tokio::select! {
            found = ready.wait_for(|ready| *ready) => found.map(drop).map_err(|_| anyhow!("The machine stopped")),
            _ = alive.wait_for(|alive| !alive) => Err(crate::error::not_now("The machine stopped before it was ready")),
        }
    }

    pub async fn quit(&self) -> Result<()> {
        match self.qmp.call("quit", json!({})).await {
            Ok(_) => {}
            Err(_) if !*self.alive.borrow() => {}
            Err(error) => return Err(error),
        }
        let mut alive = self.alive.subscribe();
        let _ = tokio::time::timeout(Duration::from_secs(10), alive.wait_for(|alive| !alive)).await;
        Ok(())
    }

    /// Ends a machine nobody follows, killing it when QEMU doesn't answer,
    /// and waits until its scope is gone.
    pub async fn discard(&self, bus: &Connection, id: &str) {
        if self.quit().await.is_err() || *self.alive.borrow() {
            let _ = process::kill(bus, id).await;
        }
        let _ = process::gone(bus, id).await;
    }

    async fn migrate(&self, capabilities: &[(&str, bool)], channels: bool) -> Result<()> {
        let capabilities: Vec<Value> = capabilities
            .iter()
            .map(|(name, on)| json!({ "capability": name, "state": on }))
            .collect();
        self.qmp
            .call(
                "migrate-set-capabilities",
                json!({ "capabilities": capabilities }),
            )
            .await?;
        let mut parameters = json!({ "max-bandwidth": UNLIMITED });
        if channels {
            parameters["multifd-channels"] = json!(MULTIFD_CHANNELS);
        }
        self.qmp.call("migrate-set-parameters", parameters).await?;
        Ok(())
    }

    fn capabilities(saving: Saving) -> (&'static [(&'static str, bool)], bool) {
        match saving {
            Saving::Everything => (
                &[
                    ("events", true),
                    ("mapped-ram", true),
                    ("multifd", true),
                    ("x-ignore-shared", false),
                ],
                true,
            ),
            Saving::AllButTemplate => (
                &[
                    ("events", true),
                    ("mapped-ram", false),
                    ("multifd", false),
                    ("x-ignore-shared", true),
                ],
                false,
            ),
        }
    }

    async fn migration_done(&self) -> Result<()> {
        let mut status = self.migration.subscribe();
        let mut alive = self.alive.subscribe();
        let finished = tokio::select! {
            finished = status.wait_for(|status| matches!(status.as_str(), "completed" | "failed" | "cancelled")) => {
                finished.map_err(|_| anyhow!("The machine stopped while its memory was saved"))?.clone()
            }
            _ = alive.wait_for(|alive| !alive) => bail!("QEMU quit while it saved or loaded the machine's memory"),
        };
        if finished != "completed" {
            let info = self
                .qmp
                .call("query-migrate", json!({}))
                .await
                .unwrap_or_default();
            bail!(
                "Saving the machine's memory {finished}: {}",
                info["error-desc"].as_str().unwrap_or("QEMU gave no reason")
            );
        }
        Ok(())
    }

    /// Saves the machine's memory and device state to `file`. The machine
    /// should be paused first, so nothing is written twice.
    pub async fn save(&self, file: &Path, saving: Saving) -> Result<()> {
        let (capabilities, channels) = Self::capabilities(saving);
        self.migrate(capabilities, channels).await?;
        self.migration.send_replace(String::new());
        self.qmp
            .call(
                "migrate",
                json!({ "uri": format!("file:{}", file.display()) }),
            )
            .await?;
        self.migration_done().await
    }

    /// Loads what `save` wrote into a QEMU started with `-incoming defer`,
    /// leaving it paused.
    pub async fn load(&self, file: &Path, saving: Saving) -> Result<()> {
        let (capabilities, channels) = Self::capabilities(saving);
        self.migrate(capabilities, channels).await?;
        self.migration.send_replace(String::new());
        self.qmp
            .call(
                "migrate-incoming",
                json!({ "uri": format!("file:{}", file.display()) }),
            )
            .await?;
        self.migration_done().await
    }

    /// A peer D-Bus connection to the machine's `org.qemu.Display1`.
    pub async fn open_display(&self) -> Result<OwnedFd> {
        let (ours, theirs) = UnixStream::pair()?;
        let name = format!("display-{}", self.displays.fetch_add(1, Ordering::Relaxed));
        self.qmp.give_fd(&name, ours.as_fd()).await?;
        self.qmp
            .call(
                "add_client",
                json!({ "protocol": "@dbus-display", "fdname": name }),
            )
            .await?;
        Ok(OwnedFd::from(theirs))
    }

    pub async fn cont(&self) -> Result<()> {
        self.qmp.call("cont", json!({})).await.map(drop)
    }

    pub async fn stop(&self) -> Result<()> {
        self.qmp.call("stop", json!({})).await.map(drop)
    }

    async fn dump(&self, format: &str) -> Result<PathBuf> {
        let count = self.dumps.fetch_add(1, Ordering::Relaxed);
        let file = self.dir.join(format!("screen-{count}.{format}"));
        self.qmp
            .call("screendump", json!({ "filename": file, "format": format }))
            .await?;
        Ok(file)
    }

    /// The screen as it is now.
    pub async fn screen(&self) -> Result<Screen> {
        let file = self.dump("ppm").await?;
        let screen = tokio::task::spawn_blocking(move || {
            let screen = screen::read(&file);
            let _ = std::fs::remove_file(&file);
            screen
        })
        .await??;
        *self.size.lock().unwrap() = Some((screen.width, screen.height));
        Ok(screen)
    }

    /// The screen as a PNG, written by QEMU.
    pub async fn screenshot(&self) -> Result<Vec<u8>> {
        let file = self.dump("png").await?;
        let png = tokio::fs::read(&file).await?;
        tokio::fs::remove_file(&file).await?;
        *self.size.lock().unwrap() = Some(screen::png_size(&png)?);
        Ok(png)
    }

    /// The screen's size, as the last picture of it had it.
    pub async fn size(&self) -> Result<(u32, u32)> {
        if let Some(size) = *self.size.lock().unwrap() {
            return Ok(size);
        }
        let screen = self.screen().await?;
        Ok((screen.width, screen.height))
    }

    pub async fn input(&self, events: Vec<Value>) -> Result<()> {
        self.qmp
            .call("input-send-event", json!({ "events": events }))
            .await
            .map(drop)
    }
}

async fn follow(run: std::sync::Arc<Run>, mut events: mpsc::UnboundedReceiver<Event>) {
    while let Some(Event { name, data }) = events.recv().await {
        match name.as_str() {
            "STOP" => {
                run.paused.send_replace(true);
            }
            "RESUME" => {
                run.paused.send_replace(false);
            }
            "MIGRATION" => {
                if let Some(status) = data["status"].as_str() {
                    run.migration.send_replace(status.to_owned());
                }
            }
            "HV_BALLOON_STATUS_REPORT" => {
                if let (Some(committed), Some(available)) =
                    (data["committed"].as_u64(), data["available"].as_u64())
                {
                    run.memory.send_replace(Some(Report {
                        committed,
                        available,
                    }));
                }
            }
            "VSERPORT_CHANGE" if data["id"] == "ready" && data["open"] == true => {
                run.mark_ready();
            }
            _ => {}
        }
    }
    run.alive.send_replace(false);
}
