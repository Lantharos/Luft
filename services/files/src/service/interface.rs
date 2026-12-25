use std::io;
use std::sync::Arc;

use luft_dbus::idle::Idle;
use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use luft_files::client::Process;
use zbus::fdo::DBusProxy;
use zbus::message::Header;
use zbus::{Connection, interface};

use super::error::Error;
use super::prompt::Prompt;
use crate::work::copy::Moved;
use crate::work::place::Place;
use crate::work::trash::Person;
use crate::work::{copy, create, processes, remove, trash};

const CHANGE: &str = "com.lantharos.files.change";
const PROCESSES: &str = "com.lantharos.files.processes";

type Pair = (Vec<u8>, Vec<u8>);

pub struct Files {
    idle: Arc<Idle>,
}

impl Files {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self { idle }
    }

    async fn allowed<T: Send + 'static>(
        &self,
        connection: &Connection,
        header: &Header<'_>,
        action: &str,
        prompt: &Prompt,
        work: impl FnOnce() -> Result<T, Error> + Send + 'static,
    ) -> Result<T, Error> {
        let _activity = self.idle.hold();
        if !polkit::is_authorized_to(connection, header, action, &prompt.details()).await? {
            return Err(Error::not_authorized());
        }
        tokio::task::spawn_blocking(work)
            .await
            .map_err(io::Error::other)?
    }
}

/// Changes the items in turn and stops at the first that can't be changed.
fn each<'a, Item>(
    items: &'a [Item],
    path: impl Fn(&'a Item) -> &'a [u8],
    mut change: impl FnMut(&'a Item) -> io::Result<()>,
) -> Result<(), Error> {
    items.iter().try_for_each(|item| {
        change(item).map_err(|error| Error::among(items.len(), path(item), &error))
    })
}

async fn caller(connection: &Connection, header: &Header<'_>) -> Result<u32, Error> {
    let sender = header.sender().ok_or_else(Error::not_authorized)?;
    Ok(DBusProxy::new(connection)
        .await?
        .get_connection_unix_user(sender.to_owned().into())
        .await?)
}

#[introspect]
#[interface(name = "com.lantharos.Files1")]
impl Files {
    async fn copy(
        &self,
        items: Vec<Pair>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let prompt = Prompt::copy(&items)?;
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            each(
                &items,
                |(source, _)| source,
                |(source, target)| copy::copy(&Place::find(source)?, &Place::find(target)?),
            )
        })
        .await
    }

    #[zbus(name = "Move")]
    async fn move_to(
        &self,
        items: Vec<Pair>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let prompt = Prompt::move_to(&items)?;
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            let mut copied = Vec::new();
            let moved = each(
                &items,
                |(source, _)| source,
                |(source, target)| {
                    let moved = copy::move_to(&Place::find(source)?, &Place::find(target)?)?;
                    if moved == Moved::Copied {
                        copied.push((source.as_slice(), target.as_slice()));
                    }
                    Ok(())
                },
            );
            let (originals, copies): (Vec<_>, Vec<_>) = copied.into_iter().unzip();
            copy::keep(&copies)?;
            each(
                &originals,
                |original| original,
                |original| remove::remove(&Place::find(original)?),
            )?;
            moved
        })
        .await
    }

    async fn delete(
        &self,
        paths: Vec<Vec<u8>>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let prompt = Prompt::delete(&paths)?;
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            each(
                &paths,
                |path| path,
                |path| remove::remove(&Place::find(path)?),
            )
        })
        .await
    }

    #[zbus(out_args("trashed"))]
    async fn trash(
        &self,
        paths: Vec<Vec<u8>>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<Vec<Pair>, Error> {
        let user = caller(connection, &header).await?;
        let prompt = Prompt::trash(&paths)?;
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            let person = Person::find(user)?;
            paths
                .iter()
                .map(|path| {
                    trash::put(path, &person)
                        .map_err(|error| Error::among(paths.len(), path, &error))
                })
                .collect()
        })
        .await
    }

    #[zbus(out_args("created"))]
    async fn make_folder(
        &self,
        path: Vec<u8>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<bool, Error> {
        let prompt = Prompt::make_folder(&path);
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            Ok(create::folder(&path)?)
        })
        .await
    }

    async fn make_file(
        &self,
        path: Vec<u8>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let prompt = Prompt::make_file(&path);
        self.allowed(connection, &header, CHANGE, &prompt, move || {
            Ok(create::file(&Place::find(&path)?)?)
        })
        .await
    }

    async fn signal(
        &self,
        processes: Vec<Process>,
        signal: i32,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let signal = processes::allowed(signal)?;
        let prompt = Prompt::signal(&processes, signal);
        self.allowed(connection, &header, PROCESSES, &prompt, move || {
            Ok(processes::signal(&processes, signal)?)
        })
        .await
    }

    async fn set_priority(
        &self,
        processes: Vec<Process>,
        nice: i32,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let prompt = Prompt::set_priority(&processes);
        self.allowed(connection, &header, PROCESSES, &prompt, move || {
            Ok(processes::set_priority(&processes, nice)?)
        })
        .await
    }
}
