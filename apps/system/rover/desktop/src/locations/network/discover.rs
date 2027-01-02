use gio::prelude::*;
use serde::Serialize;
use specta::Type;

const NETWORK: &str = "network:///";
const ATTRIBUTES: &str = "standard::display-name,standard::target-uri";
const BATCH: i32 = 64;

/// A server found nearby.
#[derive(Serialize, Type)]
pub struct NetworkPlace {
    pub name: String,
    pub uri: String,
}

pub async fn browse() -> Vec<NetworkPlace> {
    let network = gio::File::for_uri(NETWORK);
    let Ok(children) = network
        .enumerate_children_future(
            ATTRIBUTES,
            gio::FileQueryInfoFlags::NONE,
            gio::glib::Priority::DEFAULT,
        )
        .await
    else {
        return Vec::new();
    };
    let mut places = Vec::new();
    while let Ok(found) = children
        .next_files_future(BATCH, gio::glib::Priority::DEFAULT)
        .await
        && !found.is_empty()
    {
        places.extend(found.iter().filter_map(place));
    }
    places
}

fn place(info: &gio::FileInfo) -> Option<NetworkPlace> {
    let uri = info.attribute_string("standard::target-uri")?.to_string();
    url::Url::parse(&uri).ok()?.host_str()?;
    Some(NetworkPlace {
        name: info.display_name().to_string(),
        uri,
    })
}
