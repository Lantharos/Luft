use gio::prelude::*;
use serde::Serialize;

const NETWORK: &str = "network:///";
const ATTRIBUTES: &str = "standard::display-name,standard::target-uri";
const BATCH: i32 = 64;

/// A server found nearby.
#[derive(Serialize)]
pub struct NetworkPlace {
    pub name: String,
    pub uri: String,
}

pub fn browse(reply: impl FnOnce(Result<Vec<NetworkPlace>, String>) + 'static) {
    gio::File::for_uri(NETWORK).enumerate_children_async(
        ATTRIBUTES,
        gio::FileQueryInfoFlags::NONE,
        gio::glib::Priority::DEFAULT,
        gio::Cancellable::NONE,
        move |result| match result {
            Ok(children) => collect(children, Vec::new(), reply),
            Err(error) => {
                reply(Err(error.message().to_owned()));
            }
        },
    );
}

fn collect(
    children: gio::FileEnumerator,
    mut places: Vec<NetworkPlace>,
    reply: impl FnOnce(Result<Vec<NetworkPlace>, String>) + 'static,
) {
    children.clone().next_files_async(
        BATCH,
        gio::glib::Priority::DEFAULT,
        gio::Cancellable::NONE,
        move |result| {
            let infos = result.unwrap_or_default();
            if infos.is_empty() {
                reply(Ok(places));
                return;
            }
            places.extend(infos.iter().filter_map(place));
            collect(children, places, reply);
        },
    );
}

fn place(info: &gio::FileInfo) -> Option<NetworkPlace> {
    let uri = info.attribute_string("standard::target-uri")?.to_string();
    url::Url::parse(&uri).ok()?.host_str()?;
    Some(NetworkPlace {
        name: info.display_name().to_string(),
        uri,
    })
}
