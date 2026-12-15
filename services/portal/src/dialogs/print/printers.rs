use std::os::fd::BorrowedFd;

use gio::glib::{self, VariantTy};
use gio::prelude::*;
use serde::Serialize;

use crate::portal::{Results, option};

const SETTINGS: &str = "com.lantharos.Settings";
const PATH: &str = "/com/lantharos/Settings/Printing";
const PRINTING: &str = "com.lantharos.Settings.Printing";
const STOPPED: i32 = 5;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Printer {
    pub name: String,
    pub description: String,
    location: String,
    paused: bool,
    accepting: bool,
    is_default: bool,
    media: Vec<String>,
    media_default: String,
    sides: Vec<String>,
    sides_default: String,
    color_modes: Vec<String>,
    color_mode_default: String,
    max_copies: i32,
    page_ranges: bool,
}

impl Printer {
    fn read(reported: &Results) -> Option<Self> {
        let text = |key: &str| option::<String>(reported, key).unwrap_or_default();
        let texts = |key: &str| option::<Vec<String>>(reported, key).unwrap_or_default();
        let flag = |key: &str| option::<bool>(reported, key).unwrap_or_default();
        Some(Self {
            name: option(reported, "name")?,
            description: text("description"),
            location: text("location"),
            paused: option::<i32>(reported, "state") == Some(STOPPED),
            accepting: flag("accepting"),
            is_default: flag("default"),
            media: texts("media"),
            media_default: text("media-default"),
            sides: texts("sides"),
            sides_default: text("sides-default"),
            color_modes: texts("color-modes"),
            color_mode_default: text("color-mode-default"),
            max_copies: option(reported, "copies").unwrap_or(1),
            page_ranges: flag("page-ranges"),
        })
    }
}

pub async fn list(connection: &gio::DBusConnection) -> Vec<Printer> {
    let listed = connection
        .call_future(
            Some(SETTINGS),
            PATH,
            PRINTING,
            "Printers",
            None,
            VariantTy::new("(aa{sv})").ok(),
            gio::DBusCallFlags::NONE,
            -1,
        )
        .await;
    match listed.map(|reply| reply.get::<(Vec<Results>,)>()) {
        Ok(Some((printers,))) => printers.iter().filter_map(Printer::read).collect(),
        Ok(None) => Vec::new(),
        Err(error) => {
            eprintln!("luft-portal: couldn't find printers: {error}");
            Vec::new()
        }
    }
}

pub async fn submit(
    connection: &gio::DBusConnection,
    printer: &str,
    document: BorrowedFd<'_>,
    title: &str,
    job: &Results,
) -> anyhow::Result<()> {
    let documents = gio::UnixFDList::new();
    let index = documents.append(document)?;
    connection
        .call_with_unix_fd_list_future(
            Some(SETTINGS),
            PATH,
            PRINTING,
            "Print",
            Some(&(printer, glib::variant::Handle(index), title, job).to_variant()),
            Some(VariantTy::new("(u)")?),
            gio::DBusCallFlags::NONE,
            -1,
            Some(&documents),
        )
        .await?;
    Ok(())
}
