mod composer;
mod engine;
mod listing;
mod wire;

use futures_util::StreamExt;
use luft_app::dbus;
use luft_dbus_macros::introspect;
use zbus::object_server::ObjectServer;
use zbus::{MessageStream, OwnedObjectPath, connection, fdo, interface};

use crate::method::ENGINE_PREFIX;
use engine::InputMethod;
pub use listing::engines;

const COMPONENT: &str = "com.lantharos.keyboards.InputMethods";
const FACTORY_PATH: &str = "/org/freedesktop/IBus/Factory";
const ENGINE_PATH: &str = "/org/freedesktop/IBus/Engine";
const IBUS: &str = "org.freedesktop.IBus";
const IBUS_PATH: &str = "/org/freedesktop/IBus";

#[derive(Default)]
struct Factory {
    created: u32,
}

struct Service;

#[introspect]
#[interface(name = "org.freedesktop.IBus.Factory")]
impl Factory {
    async fn create_engine(
        &mut self,
        name: String,
        #[zbus(object_server)] server: &ObjectServer,
    ) -> fdo::Result<OwnedObjectPath> {
        let id = name.strip_prefix(ENGINE_PREFIX).ok_or_else(|| {
            fdo::Error::InvalidArgs(format!("{name} isn't one of Keyboards' input methods"))
        })?;
        let method = InputMethod::load(id).map_err(fdo::Error::Failed)?;
        self.created += 1;
        let path = OwnedObjectPath::try_from(format!("{ENGINE_PATH}/{}", self.created))
            .map_err(|error| fdo::Error::Failed(error.to_string()))?;
        server.at(&path, method).await?;
        server.at(&path, Service).await?;
        Ok(path)
    }
}

#[introspect]
#[interface(name = "org.freedesktop.IBus.Service")]
impl Service {
    async fn destroy(
        &self,
        #[zbus(object_server)] server: &ObjectServer,
        #[zbus(header)] header: zbus::message::Header<'_>,
    ) -> fdo::Result<()> {
        let Some(path) = header.path() else {
            return Ok(());
        };
        server.remove::<InputMethod, _>(path).await?;
        server.remove::<Service, _>(path).await?;
        Ok(())
    }
}

pub fn serve() -> Result<(), String> {
    luft_app::block_on(async {
        let address = luft_app::ibus::address()?;
        let connection = connection::Builder::address(address.as_str())
            .name(COMPONENT)
            .serve_at(FACTORY_PATH, Factory::default())
            .build()
            .await
            .map_err(|error| error.to_string())?;
        let mut messages = MessageStream::from(&connection);
        while messages.next().await.is_some() {}
        Ok(())
    })
}

pub fn reread() {
    luft_app::spawn(async {
        if let Err(error) = restart().await {
            eprintln!("Keyboards couldn't show its input methods to IBus: {error}");
        }
    });
}

async fn restart() -> Result<(), String> {
    let Ok(address) = luft_app::ibus::address() else {
        return Ok(());
    };
    let Ok(connection) = dbus::at(&address).await else {
        return Ok(());
    };
    connection
        .call_method(Some(IBUS), IBUS_PATH, Some(IBUS), "Exit", &(false,))
        .await
        .map(drop)
        .map_err(|error| error.to_string())
}
