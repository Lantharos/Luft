use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::StreamExt;
use luft_cups::Cups;
use luft_cups::drivers::DeviceId;
use tokio::sync::Notify;
use tokio::sync::mpsc::UnboundedSender;
use tokio::time::{Instant, sleep_until};
use zbus::Connection;

use super::announcements::{Announcements, Printer};
use super::home::Trusted;

const KEEP_ALIVE: Duration = Duration::from_secs(120);

#[derive(Clone, PartialEq)]
pub struct Queue {
    pub name: String,
    pub device: String,
    pub info: String,
    pub location: String,
}

#[derive(Default)]
struct Seen {
    models: Vec<DeviceId>,
    elsewhere: Vec<Queue>,
    chosen: HashSet<String>,
}

#[derive(Default)]
pub struct Discovered {
    seen: Mutex<Seen>,
    chosen: Notify,
}

impl Discovered {
    fn seen(&self) -> std::sync::MutexGuard<'_, Seen> {
        self.seen
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
    }

    pub fn models(&self) -> Vec<DeviceId> {
        self.seen().models.clone()
    }

    pub fn elsewhere(&self) -> Vec<Queue> {
        self.seen().elsewhere.clone()
    }

    pub async fn choose(&self, cups: &Cups, name: &str) -> Option<std::io::Result<()>> {
        let queue = self
            .seen()
            .elsewhere
            .iter()
            .find(|queue| queue.name == name)?
            .clone();
        let created = queue.create(cups).await;
        if created.is_ok() {
            let mut seen = self.seen();
            seen.elsewhere.retain(|queue| queue.name != name);
            seen.chosen.insert(name.to_owned());
            self.chosen.notify_one();
        }
        Some(created)
    }

    fn sort(
        &self,
        printers: Vec<(Printer, HashSet<(i32, i32)>)>,
        trusted: &Trusted,
    ) -> HashMap<String, Queue> {
        let mut seen = self.seen();
        seen.models = printers
            .iter()
            .map(|(printer, _)| printer.id.clone())
            .collect();
        let (kept, elsewhere) =
            printers
                .into_iter()
                .partition::<Vec<_>, _>(|(printer, networks)| {
                    networks
                        .iter()
                        .any(|(interface, _)| trusted.reaches(*interface))
                        || seen.chosen.contains(&printer.queue.name)
                });
        seen.elsewhere = elsewhere
            .into_iter()
            .map(|(printer, _)| printer.queue)
            .collect();
        kept.into_iter()
            .map(|(printer, _)| (printer.queue.name.clone(), printer.queue))
            .collect()
    }
}

impl Queue {
    async fn create(&self, cups: &Cups) -> std::io::Result<()> {
        cups.create_local(&self.name, &self.device, &self.info, &self.location)
            .await
    }
}

async fn keep(cups: &Cups, queue: &Queue) {
    if let Err(error) = queue.create(cups).await {
        eprintln!("Couldn't set up {}: {error}", queue.info);
    }
}

pub async fn run(
    system: Connection,
    cups: Arc<Cups>,
    discovered: Arc<Discovered>,
    changed: UnboundedSender<()>,
) -> zbus::Result<()> {
    let announcements = Announcements::default();
    let mut networks = super::home::changes(&system).await?;
    let follow_networks = async {
        while networks.next().await.is_some() {
            announcements.changed.notify_one();
        }
        Ok(())
    };
    let set_up = async {
        set_up(&system, &cups, &discovered, &announcements, &changed).await;
        Ok(())
    };
    tokio::try_join!(announcements.follow(&system), follow_networks, set_up)?;
    Ok(())
}

async fn set_up(
    system: &Connection,
    cups: &Cups,
    discovered: &Discovered,
    announcements: &Announcements,
    changed: &UnboundedSender<()>,
) {
    let mut kept: HashMap<String, Queue> = HashMap::new();
    let mut refresh = Instant::now();
    loop {
        tokio::select! {
            _ = sleep_until(refresh), if !kept.is_empty() => {
                for queue in kept.values() {
                    keep(cups, queue).await;
                }
                refresh = Instant::now() + KEEP_ALIVE;
                continue;
            }
            _ = announcements.changed.notified() => {}
            _ = discovered.chosen.notified() => {}
        }
        let trusted = Trusted::read(system).await;
        let wanted = discovered.sort(announcements.current(), &trusted);
        for (name, queue) in &wanted {
            if kept.get(name) != Some(queue) {
                keep(cups, queue).await;
            }
        }
        if kept.is_empty() {
            refresh = Instant::now() + KEEP_ALIVE;
        }
        kept = wanted;
        let _ = changed.send(());
    }
}
