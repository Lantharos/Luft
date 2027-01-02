use std::cell::RefCell;
use std::collections::BTreeMap;
use std::error::Error;
use std::path::PathBuf;

use adler::{App, State, Topic, command, data};
use gio::{Cancellable, File, FileCreateFlags, IOErrorEnum, glib, prelude::*};
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

/// How folders are shown.
pub static LAYOUT: Topic<Layout> = Topic::new("layout").from_setup();

/// How folders that were arranged by hand are shown, by their address.
pub static FOLDER_VIEWS: Topic<BTreeMap<String, View>> = Topic::new("folder-views").from_setup();

const VIEWS: &str = "folderViewModes";

#[data]
#[derive(Clone, Copy)]
pub enum View {
    List,
    Grid,
    Columns,
}

#[data]
#[derive(Clone, Copy)]
pub enum SortBy {
    Name,
    Type,
    Date,
    Size,
}

#[data]
#[derive(Clone, Copy)]
pub enum GroupBy {
    None,
    Kind,
    Date,
}

#[data]
#[derive(Clone, Copy)]
pub enum ColumnId {
    Date,
    Size,
    Kind,
}

#[data]
pub struct Column {
    pub id: ColumnId,
    pub width: f64,
    pub visible: bool,
}

/// What was never chosen is missing.
#[data]
pub struct Layout {
    pub sort_by: Option<SortBy>,
    pub sort_asc: Option<bool>,
    pub grid_size: Option<u32>,
    pub show_hidden: Option<bool>,
    pub list_columns: Option<Vec<Column>>,
    pub group_by: Option<GroupBy>,
    pub details_open: Option<bool>,
}

fn kept<T: DeserializeOwned>(settings: &Value, key: &str) -> Option<T> {
    T::deserialize(&settings[key]).ok()
}

impl Layout {
    fn of(settings: &Value) -> Self {
        Self {
            sort_by: kept(settings, "sortBy"),
            sort_asc: kept(settings, "sortAsc"),
            grid_size: kept(settings, "gridSize"),
            show_hidden: kept(settings, "showHidden"),
            list_columns: kept(settings, "listColumns"),
            group_by: kept(settings, "groupBy"),
            details_open: kept(settings, "detailsOpen"),
        }
    }
}

/// What Rover remembers between windows. Each change reads the file again, as other windows write to
/// it too.
pub struct Settings {
    /// The settings themselves, when nothing may be written down.
    memory: Option<RefCell<Value>>,
}

impl Settings {
    /// The person's own, which a preview changes only for itself.
    pub fn open() -> Self {
        let own = Self { memory: None };
        if super::super::preview() {
            return Self {
                memory: Some(RefCell::new(own.read())),
            };
        }
        own
    }

    /// Settings of nobody, which are gone with the window.
    pub fn blank() -> Self {
        Self {
            memory: Some(RefCell::new(json!({}))),
        }
    }

    pub fn read(&self) -> Value {
        match &self.memory {
            Some(memory) => memory.borrow().clone(),
            None => load().map_or_else(|_| json!({}), |(settings, _)| settings),
        }
    }

    /// Changes them, and gives them as they are then.
    pub fn change(&self, change: impl FnOnce(&mut Value)) -> Result<Value, String> {
        if let Some(memory) = &self.memory {
            change(&mut memory.borrow_mut());
            return Ok(memory.borrow().clone());
        }
        let (mut settings, etag) = load().map_err(|error| error.to_string())?;
        change(&mut settings);
        save(&settings, etag.as_deref()).map_err(|error| error.to_string())?;
        Ok(settings)
    }
}

fn file() -> PathBuf {
    glib::user_config_dir().join("rover/settings.json")
}

fn load() -> Result<(Value, Option<glib::GString>), Box<dyn Error>> {
    match File::for_path(file()).load_contents(Cancellable::NONE) {
        Ok((bytes, etag)) => Ok((serde_json::from_slice(&bytes)?, etag)),
        Err(error) if error.matches(IOErrorEnum::NotFound) => Ok((json!({}), None)),
        Err(error) => Err(error.into()),
    }
}

fn save(settings: &Value, etag: Option<&str>) -> Result<(), Box<dyn Error>> {
    let target = file();
    std::fs::create_dir_all(target.parent().expect("in the folder of settings"))?;
    File::for_path(target).replace_contents(
        &serde_json::to_vec(settings)?,
        etag,
        false,
        FileCreateFlags::PRIVATE,
        Cancellable::NONE,
    )?;
    Ok(())
}

/// Tells the interface how folders are shown.
pub fn announce(app: &App, settings: &Value) {
    app.send(&LAYOUT, &Layout::of(settings));
    let views: BTreeMap<String, Value> = kept(settings, VIEWS).unwrap_or_default();
    let views = views
        .into_iter()
        .filter_map(|(folder, view)| Some((folder, serde_json::from_value(view).ok()?)))
        .collect();
    app.send(&FOLDER_VIEWS, &views);
}

/// Remembers how folders are shown.
#[command]
pub fn keep_layout(settings: State<Settings>, layout: Layout) -> Result<(), String> {
    let Value::Object(layout) = json!(layout) else {
        unreachable!("a struct is an object");
    };
    settings.change(|settings| {
        for (key, value) in layout {
            settings[key] = value;
        }
    })?;
    Ok(())
}

/// Remembers how one folder is shown.
#[command]
pub fn keep_folder_view(
    settings: State<Settings>,
    address: String,
    view: View,
) -> Result<(), String> {
    settings.change(|settings| settings[VIEWS][address] = json!(view))?;
    Ok(())
}
