use zbus::Connection;

use super::battery::{self, DESTINATION, DEVICE};
use super::failed;

const DAY: u32 = 24 * 60 * 60;
const SAMPLES: u32 = 24;

pub async fn charge(connection: &Connection) -> Result<Vec<f64>, String> {
    let devices = battery::devices(connection).await?;
    let Some(pack) = battery::packs(&devices).into_iter().next() else {
        return Ok(Vec::new());
    };
    let mut samples: Vec<(u32, f64, u32)> = connection
        .call_method(
            Some(DESTINATION),
            pack.path.as_str(),
            Some(DEVICE),
            "GetHistory",
            &("charge", DAY, SAMPLES),
        )
        .await
        .map_err(failed)?
        .body()
        .deserialize()
        .map_err(failed)?;
    samples.sort_by_key(|(time, ..)| *time);
    Ok(samples.into_iter().map(|(_, level, _)| level).collect())
}
