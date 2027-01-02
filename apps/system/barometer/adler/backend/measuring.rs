use std::time::Duration;

use adler::{App, Event, State, Topic, command};
use barometer_lib::{Devices, Moment, Monitor, Reading, View};

/// What the computer has that can be measured.
pub static DEVICES: Topic<Devices> = Topic::new("devices");
/// Another moment was measured.
pub static MEASURED: Event<Moment> = Event::new("measured");

pub fn start(app: &App, interval: Duration) {
    barometer_lib::raise_file_limit();
    let readings = app.clone();
    app.manage(Monitor::start(interval, move |reading| match reading {
        Reading::Devices(devices) => readings.send(&DEVICES, &devices),
        Reading::Moment(moment) => readings.emit(&MEASURED, *moment),
    }));
}

/// Measures what the window shows, and nothing while it can’t be seen.
#[command]
pub fn measure(monitor: State<Monitor>, view: View) {
    monitor.view(view);
}
