pub mod queue;
pub mod setup;

use serde::Serialize;

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct PrintersState {
    printers: Vec<queue::Printer>,
    available: Vec<AvailablePrinter>,
    jobs: Vec<queue::PrintJob>,
}

#[derive(Serialize, specta::Type)]
struct AvailablePrinter {
    name: String,
    description: String,
    location: String,
}

pub async fn read() -> Result<PrintersState, String> {
    let (printers, jobs) = tokio::join!(queue::printers(), queue::jobs());
    let available = queue::proxy().await?.available().await.unwrap_or_default();
    Ok(PrintersState {
        printers: printers?,
        available: available
            .into_iter()
            .map(|(name, description, location)| AvailablePrinter {
                name,
                description,
                location,
            })
            .collect(),
        jobs: jobs.unwrap_or_default(),
    })
}
