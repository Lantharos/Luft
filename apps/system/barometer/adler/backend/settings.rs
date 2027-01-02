use std::time::Duration;

use adler::{App, State, Topic, Type, command};
use barometer_lib::Monitor;
use serde::{Deserialize, Serialize};

const FILE: &str = "barometer/settings.json";

/// How Barometer measures and shows it.
pub static SETTINGS: Topic<Settings> = Topic::new("settings").from_setup();

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Temperature {
    Celsius,
    Fahrenheit,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Ascending,
    Descending,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Sort {
    pub column: String,
    pub direction: Direction,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// How often to measure, in milliseconds.
    pub interval: u64,
    /// How far back graphs reach, in seconds.
    pub history: u64,
    pub temperature: Temperature,
    pub animate_graphs: bool,
    pub network_bits: bool,
    pub normalize_cpu: bool,
    pub show_virtual: bool,
    pub flat: bool,
    pub columns: Vec<String>,
    pub sort: Sort,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            interval: 1000,
            history: 60,
            temperature: Temperature::Celsius,
            animate_graphs: true,
            network_bits: false,
            normalize_cpu: true,
            show_virtual: false,
            flat: false,
            columns: ["cpu", "memory", "read", "write", "gpu"]
                .map(str::to_owned)
                .into(),
            sort: Sort {
                column: "cpu".into(),
                direction: Direction::Descending,
            },
        }
    }
}

impl Settings {
    fn interval(&self) -> Duration {
        Duration::from_millis(self.interval)
    }
}

/// Gives the interface the settings, and says how often to measure.
pub fn load(app: &App) -> Duration {
    let settings: Settings = luft_app::settings::load(FILE).unwrap_or_default();
    app.send(&SETTINGS, &settings);
    settings.interval()
}

#[command]
pub fn change_settings(
    app: App,
    monitor: State<Monitor>,
    settings: Settings,
) -> Result<(), String> {
    app.send(&SETTINGS, &settings);
    monitor.set_interval(settings.interval());
    luft_app::settings::save(FILE, &settings)
}
