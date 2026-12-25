use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, MutexGuard};

use futures_util::StreamExt;
use futures_util::stream::FuturesUnordered;
use luft_cups::drivers::DeviceId;
use luft_dbus_macros::introspect;
use tokio::sync::Notify;
use zbus::fdo::{DBusProxy, NameOwnerChangedStream};
use zbus::{Connection, OwnedObjectPath, proxy};

use super::discovery::Queue;

const AVAHI: &str = "org.freedesktop.Avahi";
const SERVICE: &str = "_ipp._tcp";
const UNSPECIFIED: i32 = -1;
const DEFAULT_RESOURCE: &str = "ipp/print";
const DRIVERLESS_FORMATS: [&str; 3] = ["image/urf", "image/pwg-raster", "application/pdf"];

#[introspect]
#[proxy(
    interface = "org.freedesktop.Avahi.Server2",
    default_service = "org.freedesktop.Avahi",
    default_path = "/"
)]
trait Avahi {
    fn service_browser_prepare(
        &self,
        interface: i32,
        protocol: i32,
        kind: &str,
        domain: &str,
        flags: u32,
    ) -> zbus::Result<OwnedObjectPath>;

    #[allow(clippy::too_many_arguments)]
    fn resolve_service(
        &self,
        interface: i32,
        protocol: i32,
        name: &str,
        kind: &str,
        domain: &str,
        address_protocol: i32,
        flags: u32,
    ) -> zbus::Result<(
        i32,
        i32,
        String,
        String,
        String,
        String,
        i32,
        String,
        u16,
        Vec<Vec<u8>>,
        u32,
    )>;
}

#[introspect]
#[proxy(
    interface = "org.freedesktop.Avahi.ServiceBrowser",
    default_service = "org.freedesktop.Avahi"
)]
trait Browser {
    fn start(&self) -> zbus::Result<()>;

    #[zbus(signal)]
    fn item_new(
        &self,
        interface: i32,
        protocol: i32,
        name: String,
        kind: String,
        domain: String,
        flags: u32,
    ) -> zbus::Result<()>;

    #[zbus(signal)]
    fn item_remove(
        &self,
        interface: i32,
        protocol: i32,
        name: String,
        kind: String,
        domain: String,
        flags: u32,
    ) -> zbus::Result<()>;
}

type Instance = (i32, i32);

#[derive(Clone)]
pub struct Printer {
    pub queue: Queue,
    pub id: DeviceId,
}

#[derive(Default)]
struct Announced {
    seen: HashSet<Instance>,
    untried: Vec<Instance>,
    resolving: bool,
    printer: Option<Printer>,
}

/// The printers Avahi announces, and the networks each one is on.
#[derive(Default)]
pub struct Announcements {
    printers: Mutex<HashMap<String, Announced>>,
    pub changed: Notify,
}

impl Announcements {
    fn printers(&self) -> MutexGuard<'_, HashMap<String, Announced>> {
        self.printers
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
    }

    pub fn current(&self) -> Vec<(Printer, HashSet<Instance>)> {
        self.printers()
            .values()
            .filter_map(|announced| Some((announced.printer.clone()?, announced.seen.clone())))
            .collect()
    }

    fn add(&self, name: &str, instance: Instance) -> bool {
        let mut printers = self.printers();
        let announced = printers.entry(name.to_owned()).or_default();
        announced.seen.insert(instance);
        if announced.printer.is_some() {
            self.changed.notify_one();
            return false;
        }
        if announced.resolving {
            announced.untried.push(instance);
            return false;
        }
        announced.resolving = true;
        true
    }

    fn remove(&self, name: &str, instance: Instance) {
        let mut printers = self.printers();
        let Some(announced) = printers.get_mut(name) else {
            return;
        };
        announced.seen.remove(&instance);
        announced.untried.retain(|untried| *untried != instance);
        if announced.seen.is_empty() {
            printers.remove(name);
        }
        self.changed.notify_one();
    }

    fn resolved(&self, name: &str, printer: Option<Printer>) -> Option<Instance> {
        let mut printers = self.printers();
        let announced = printers.get_mut(name)?;
        if printer.is_none() {
            let next = announced.untried.pop();
            announced.resolving = next.is_some();
            return next;
        }
        announced.printer = printer;
        self.changed.notify_one();
        None
    }

    /// Follows Avahi for as long as the system bus is there, starting over
    /// whenever it is started again.
    pub async fn follow(&self, system: &Connection) -> zbus::Result<()> {
        let mut owners = DBusProxy::new(system)
            .await?
            .receive_name_owner_changed_with_args(&[(0, AVAHI)])
            .await?;
        loop {
            tokio::select! {
                Err(error) = self.browse(system) => {
                    eprintln!("Printers on the network won't show up: {error}");
                    appeared(&mut owners).await;
                }
                () = appeared(&mut owners) => {}
            }
            self.printers().clear();
            self.changed.notify_one();
        }
    }

    /// Follows one run of Avahi. Every signal is taken off the bus
    /// while printers resolve, since a full queue would keep the answers from arriving.
    async fn browse(&self, system: &Connection) -> zbus::Result<()> {
        let avahi = AvahiProxy::new(system).await?;
        let path = avahi
            .service_browser_prepare(UNSPECIFIED, UNSPECIFIED, SERVICE, "", 0)
            .await?;
        let browser = BrowserProxy::builder(system).path(path).build().await?;
        let added = browser.receive_item_new().await?;
        let removed = browser.receive_item_remove().await?;
        tokio::try_join!(browser.start(), self.listen(&avahi, added, removed))?;
        Ok(())
    }

    async fn listen(
        &self,
        avahi: &AvahiProxy<'_>,
        mut added: ItemNewStream,
        mut removed: ItemRemoveStream,
    ) -> zbus::Result<()> {
        let mut resolving = FuturesUnordered::new();
        loop {
            tokio::select! {
                Some(item) = added.next() => {
                    let Ok(item) = item.args() else { continue };
                    let instance = (item.interface, item.protocol);
                    if self.add(&item.name, instance) {
                        resolving.push(resolve(avahi, instance, item.name.clone(), item.domain.clone()));
                    }
                }
                Some(item) = removed.next() => {
                    let Ok(item) = item.args() else { continue };
                    self.remove(&item.name, (item.interface, item.protocol));
                }
                Some((name, domain, printer)) = resolving.next() => {
                    if let Some(instance) = self.resolved(&name, printer) {
                        resolving.push(resolve(avahi, instance, name, domain));
                    }
                }
                else => return Ok(()),
            }
        }
    }
}

async fn appeared(owners: &mut NameOwnerChangedStream) {
    while let Some(signal) = owners.next().await {
        if signal.args().is_ok_and(|args| args.new_owner.is_some()) {
            return;
        }
    }
    std::future::pending().await
}

fn text(record: &[Vec<u8>], key: &str) -> Option<String> {
    record.iter().find_map(|entry| {
        let entry = String::from_utf8_lossy(entry);
        let (name, value) = entry.split_once('=')?;
        name.eq_ignore_ascii_case(key).then(|| value.to_owned())
    })
}

fn driverless(record: &[Vec<u8>]) -> bool {
    text(record, "URF").is_some()
        || text(record, "pdl").is_some_and(|formats| {
            DRIVERLESS_FORMATS
                .iter()
                .any(|format| formats.contains(format))
        })
}

async fn resolve(
    avahi: &AvahiProxy<'_>,
    (interface, protocol): Instance,
    name: String,
    domain: String,
) -> (String, String, Option<Printer>) {
    let answer = avahi
        .resolve_service(interface, protocol, &name, SERVICE, &domain, UNSPECIFIED, 0)
        .await;
    let printer = answer
        .ok()
        .and_then(|(_, _, _, _, _, host, _, _, port, record, _)| {
            described(&name, &host, port, &record)
        });
    (name, domain, printer)
}

fn described(name: &str, host: &str, port: u16, record: &[Vec<u8>]) -> Option<Printer> {
    if !driverless(record) {
        return None;
    }
    let resource = text(record, "rp").unwrap_or_else(|| DEFAULT_RESOURCE.to_owned());
    let product = text(record, "ty").filter(|product| !product.is_empty());
    Some(Printer {
        queue: Queue {
            name: name.to_owned(),
            device: format!("ipp://{}:{port}/{resource}", host.trim_end_matches('.')),
            info: product.clone().unwrap_or_else(|| name.to_owned()),
            location: text(record, "note").unwrap_or_default(),
        },
        id: DeviceId {
            make: text(record, "usb_MFG").unwrap_or_default(),
            model: text(record, "usb_MDL").or(product).unwrap_or_default(),
        },
    })
}
