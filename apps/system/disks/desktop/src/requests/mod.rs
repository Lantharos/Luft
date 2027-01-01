mod drives;
mod encryption;
mod images;
mod partitions;
mod space;
mod systems;
mod volumes;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Disks;

/// Something to do for the person, which can take a while or fail.
#[derive(Deserialize)]
#[serde(tag = "about", rename_all = "camelCase")]
pub enum Request {
    Drives(drives::Request),
    Encryption(encryption::Request),
    Images(images::Request),
    Partitions(partitions::Request),
    Space(space::Request),
    Systems(systems::Request),
    Volumes(volumes::Request),
}

type Answer = Result<Value, String>;

fn answer(value: impl Serialize) -> Answer {
    serde_json::to_value(value).map_err(|error| error.to_string())
}

/// Runs `work`, which waits for the disk, without holding up anything else.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

impl Disks {
    pub async fn carry_out(&self, request: Request) -> Answer {
        match request {
            Request::Drives(request) => drives::carry_out(self, request).await,
            Request::Encryption(request) => encryption::carry_out(request).await,
            Request::Images(request) => images::carry_out(self, request).await,
            Request::Partitions(request) => partitions::carry_out(self, request).await,
            Request::Space(request) => space::carry_out(self, request).await,
            Request::Systems(request) => systems::carry_out(self, request).await,
            Request::Volumes(request) => volumes::carry_out(request).await,
        }
    }
}
