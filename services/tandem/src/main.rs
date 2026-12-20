mod cli;
mod files;
mod launch;
mod mcp;
mod offscreen;
mod service;
mod target;

use std::ffi::OsString;
use std::path::PathBuf;
use std::process::ExitCode;

use clap::Parser;
use zbus::Fd;

use cli::{Action, At, Cli};
use files::{Output, scratch_file};
use launch::{STUB, launch, start_program};
use service::{Failure, Peek, Window, connect_display, connect_session, windows};

async fn connection(handle: Option<&str>) -> Result<Peek, Failure> {
    match handle {
        Some(handle) if !target::is_handle(handle) => Err(Failure("Invalid handle".into())),
        Some(handle) if offscreen::is_running(handle) => {
            connect_display(&offscreen::bus(handle)?).await
        }
        _ => connect_session().await,
    }
}

fn summary(window: &Window) -> String {
    let size = format!("{}x{}", window.width, window.height);
    let state = if window.focused { "focused" } else { "-" };
    let title = if window.access == "ask" {
        "(hidden until you may see it)"
    } else {
        &window.title
    };
    format!(
        "{:<8} {:<6} {:<11} {:<8} {:<36} {}",
        window.id, window.access, size, state, window.app, title
    )
}

fn describe(window: &Window) -> serde_json::Value {
    let target = if window.handle.is_empty() {
        window.id.to_string()
    } else {
        format!("{}:{}", window.handle, window.id)
    };
    serde_json::json!({
        "target":target,
        "id": window.id, "app": window.app, "name": window.name, "title": window.title,
        "width": window.width, "height": window.height, "scale": window.scale,
        "focused": window.focused, "access": window.access, "handle": window.handle,
    })
}

async fn list(handle: Option<&str>, json: bool) -> Result<(), Failure> {
    let windows = windows(&connection(handle).await?, handle.unwrap_or_default()).await?;
    if json {
        let entries: Vec<_> = windows.iter().map(describe).collect();
        println!("{}", serde_json::Value::Array(entries));
        return Ok(());
    }
    println!(
        "{:<8} {:<6} {:<11} {:<8} {:<36} TITLE",
        "ID", "ACCESS", "SIZE", "STATE", "APP"
    );
    for window in &windows {
        println!("{}", summary(window));
    }
    Ok(())
}

async fn capture(
    output: Option<PathBuf>,
    prefix: &str,
    shoot: impl AsyncFnOnce(Fd<'_>) -> zbus::Result<()>,
) -> Result<(), Failure> {
    let output = Output::create(output, prefix)?;
    let result = shoot(Fd::from(&output.file)).await.map_err(Failure::from);
    let (path, ()) = output.finish(result)?;
    println!("{}", path.display());
    Ok(())
}

async fn wait_for_window(handle: &str, timeout: u32) -> Result<Window, Failure> {
    connection(Some(handle))
        .await?
        .wait_for_window(handle, timeout)
        .await
        .map_err(Failure::from)
        .and_then(Window::try_from)
}

async fn run(
    here: bool,
    shared: bool,
    size: &str,
    wait: Option<u32>,
    log: Option<PathBuf>,
    command: &[OsString],
) -> Result<String, Failure> {
    let log = std::path::absolute(match log {
        Some(log) => log,
        None => scratch_file("run", "log")?,
    })?;
    let mut display = None;
    let handle = if here {
        launch(&connect_session().await?, command, &log).await?
    } else {
        let started = offscreen::start(command, size, shared, &log)?;
        display.insert(started).handle.clone()
    };
    let place = if here {
        "on the screen"
    } else {
        "on a hidden display"
    };
    eprintln!(
        "Started {} {place}. Its output goes to {}",
        command[0].to_string_lossy(),
        log.display()
    );
    if let Some(timeout) = wait {
        let window = wait_for_window(&handle, timeout)
            .await
            .map_err(|Failure(message)| {
                match display.as_mut().and_then(offscreen::Started::ending) {
                    Some(status) => Failure(format!(
                        "The program quit before opening a window ({status}). Its output is in {}",
                        log.display()
                    )),
                    None => Failure(format!(
                        "{message}. Use tandem stop {handle} to close the program. Its output is in {}",
                        log.display()
                    )),
                }
            })?;
        eprintln!("{}", summary(&window));
    }
    Ok(handle)
}

async fn observe(
    target: &target::Target,
    file: &std::fs::File,
) -> Result<serde_json::Value, Failure> {
    let service = connection(target.handle()).await?;
    let window = target.resolve(&service).await?;
    service.capture_window(window.id, Fd::from(file)).await?;
    let updated = windows(&service, target.handle().unwrap_or_default())
        .await?
        .into_iter()
        .find(|current| current.id == window.id);
    Ok(describe(updated.as_ref().unwrap_or(&window)))
}

async fn point(at: At) -> Result<(Peek, u64, f64, f64), Failure> {
    let tandem = connection(at.window.handle()).await?;
    let window = at.window.resolve(&tandem).await?;
    Ok((tandem, window.id, at.x, at.y))
}

async fn dispatch(action: Action) -> Result<(), Failure> {
    match action {
        Action::Mcp => mcp::serve().await,
        Action::Observe { window } => {
            let output = Output::create(None, "observe")?;
            let result = observe(&window, &output.file).await;
            let (path, mut info) = output.finish(result)?;
            info["image"] = path.display().to_string().into();
            println!("{info}");
            Ok(())
        }
        Action::List { handle, json } => list(handle.as_deref(), json).await,
        Action::Capture { window, output } => {
            let tandem = connection(window.handle()).await?;
            let window = window.resolve(&tandem).await?;
            capture(output, &format!("window-{}", window.id), async |fd| {
                tandem.capture_window(window.id, fd).await
            })
            .await
        }
        Action::Screen { handle, output } => {
            let tandem = connection(handle.as_deref()).await?;
            capture(output, "screen", async |fd| tandem.capture_screen(fd).await).await
        }
        Action::Run {
            here,
            shared,
            size,
            wait_window,
            timeout,
            log,
            command,
        } => {
            let handle = run(
                here,
                shared,
                &size,
                wait_window.then_some(timeout * 1000),
                log,
                &command,
            )
            .await?;
            println!("{handle}");
            Ok(())
        }
        input => interact(input).await,
    }
}

async fn interact(action: Action) -> Result<(), Failure> {
    match action {
        Action::List { .. }
        | Action::Run { .. }
        | Action::Mcp
        | Action::Observe { .. }
        | Action::Capture { .. }
        | Action::Screen { .. } => Err(Failure("Expected a window interaction".into())),
        Action::Stop { handle } => Ok(connection(Some(&handle)).await?.stop(&handle).await?),
        Action::Click { at, button, double } => {
            let (service, id, x, y) = point(at).await?;
            Ok(service
                .click(id, x, y, button.number(), if double { 2 } else { 1 })
                .await?)
        }
        Action::Move { at } => {
            let (service, id, x, y) = point(at).await?;
            Ok(service.move_to(id, x, y).await?)
        }
        Action::Drag {
            at,
            to_x,
            to_y,
            button,
        } => {
            let (service, id, x, y) = point(at).await?;
            Ok(service.drag(id, x, y, to_x, to_y, button.number()).await?)
        }
        Action::Scroll { at, dy, dx } => {
            let (service, id, x, y) = point(at).await?;
            Ok(service.scroll(id, x, y, dx, dy).await?)
        }
        Action::Type { window, text } => {
            let tandem = connection(window.handle()).await?;
            Ok(tandem
                .type_text(window.resolve(&tandem).await?.id, &text)
                .await?)
        }
        Action::Key {
            window,
            combo,
            hold,
        } => {
            let tandem = connection(window.handle()).await?;
            Ok(tandem
                .key(window.resolve(&tandem).await?.id, &combo, hold.as_millis())
                .await?)
        }
    }
}

fn main() -> ExitCode {
    luft_dbus::panics::report();
    let arguments: Vec<OsString> = std::env::args_os().collect();
    match arguments.get(1).and_then(|argument| argument.to_str()) {
        Some(STUB) => return start_program(&arguments[2..]),
        Some(offscreen::HOST) => return offscreen::host(&arguments[2..]),
        _ => {}
    }
    match zbus::block_on(dispatch(Cli::parse().command)) {
        Ok(()) => ExitCode::SUCCESS,
        Err(Failure(message)) => {
            eprintln!("tandem: {message}");
            ExitCode::FAILURE
        }
    }
}
