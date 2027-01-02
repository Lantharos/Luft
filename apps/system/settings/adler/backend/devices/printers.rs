use std::collections::HashMap;

use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use luft_dbus::failed;
use settings_lib::printers::setup::{PrinterDevice, PrinterDriver};
use settings_lib::printers::{self, PrintersState, queue, setup};

use super::super::{following, outside};

/// The printers and what they print, unless nothing can print.
static PRINTERS: Topic<Option<PrintersState>> = Topic::new("printers");

pub async fn follow(app: &App) {
    following(app, &PRINTERS, async {
        let proxy = queue::proxy().await?;
        let mut changes = proxy.receive_changed().await.map_err(failed)?;
        loop {
            app.send(&PRINTERS, &Some(printers::read().await?));
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

/// Adds a printer that says itself how to print on it.
#[command]
async fn use_printer(name: String) -> Result<(), String> {
    let queue = queue::proxy().await?;
    queue.add_available(&name).await.map_err(failed)
}

/// The printers around that need a driver.
#[command]
async fn find_printers() -> Result<Vec<PrinterDevice>, String> {
    setup::devices().await
}

#[command]
async fn find_drivers(device_id: String, model: String) -> Result<Vec<PrinterDriver>, String> {
    setup::drivers(&device_id, &model).await
}

/// Adds a printer with a driver, and gives the name it got.
#[command]
async fn add_printer(
    device: String,
    driver: String,
    name: String,
    location: String,
) -> Result<String, String> {
    setup::add(&device, &driver, &name, &location).await
}

#[command]
async fn configure_printer(name: String, options: HashMap<String, String>) -> Result<(), String> {
    setup::configure(&name, &options).await
}

#[command]
async fn remove_printer(name: String) -> Result<(), String> {
    setup::remove(&name).await
}

#[command]
async fn set_default_printer(name: String) -> Result<(), String> {
    let queue = queue::proxy().await?;
    queue.set_default(&name).await.map_err(failed)
}

#[command]
async fn print_test_page(name: String) -> Result<u32, String> {
    let queue = queue::proxy().await?;
    queue.print_test_page(&name).await.map_err(failed)
}

#[command]
async fn cancel_print_job(printer: String, job: u32) -> Result<(), String> {
    let queue = queue::proxy().await?;
    queue.cancel_job(&printer, job).await.map_err(failed)
}

pub fn printers(app: Builder) -> Builder {
    app.commands(outside(commands![
        use_printer,
        find_printers,
        find_drivers,
        add_printer,
        configure_printer,
        remove_printer,
        set_default_printer,
        print_test_page,
        cancel_print_job,
    ]))
    .topics(topics![PRINTERS])
}
