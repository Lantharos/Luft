use adler::{App, State, command};
use barometer_lib::{Details, Monitor, Signal, Target};

/// Does something to tasks that can take a while, such as when it asks for a password.
async fn with(
    monitor: State<Monitor>,
    work: impl FnOnce(Monitor) -> Result<(), String> + Send + 'static,
) -> Result<(), String> {
    let monitor = Monitor::clone(&monitor);
    adler::blocking(move || work(monitor)).await
}

/// Ends, pauses or resumes an app or processes.
#[command]
pub async fn signal(monitor: State<Monitor>, target: Target, signal: Signal) -> Result<(), String> {
    with(monitor, move |monitor| monitor.signal(&target, signal)).await
}

/// Asks an app to quit, and ends it when it hasn’t after a while.
#[command]
pub async fn stop(monitor: State<Monitor>, app: String) -> Result<(), String> {
    with(monitor, move |monitor| monitor.stop(&app)).await
}

/// Changes how much processor time an app or processes get, from -20 for the most to 19.
#[command]
pub async fn set_priority(
    monitor: State<Monitor>,
    target: Target,
    nice: i32,
) -> Result<(), String> {
    with(monitor, move |monitor| monitor.set_priority(&target, nice)).await
}

/// Everything the system knows about a process.
#[command]
pub async fn details(pid: u32) -> Result<Details, String> {
    adler::blocking(move || barometer_lib::details(pid)).await
}

/// Opens an app by its key.
#[command]
pub async fn open_app(window: App, app: String) -> Result<(), String> {
    let token = window.activation_token().await;
    adler::blocking(move || barometer_lib::open_app(&app, token.as_deref())).await
}
