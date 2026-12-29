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
use service::{Failure, Tandem, Window, connect_display, connect_session, windows};

async fn connection(handle: Option<&str>) -> Result<Tandem, Failure> {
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
        "workspace":window.workspace, "independent": window.independent, "paused": window.paused,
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
    workspace: bool,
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
    let handle = if here || workspace {
        launch(&connect_session().await?, command, &log, workspace).await?
    } else {
        connect_session().await?.request_private().await?;
        let started = offscreen::start(command, size, shared, &log)?;
        display.insert(started).handle.clone()
    };
    let place = if workspace {
        "on the agent workspace"
    } else if here {
        "on the screen"
    } else {
        "in a private workspace"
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

async fn nodes(service: &Tandem, id: u64) -> Result<serde_json::Value, Failure> {
    let tree = service.inspect(id).await?;
    let tree = serde_json::from_str::<serde_json::Value>(&tree)
        .ok()
        .filter(|v| v.is_array());
    Ok(tree.unwrap_or_else(|| serde_json::json!([])))
}

async fn inspect(service: &Tandem, id: u64) -> Result<Option<serde_json::Value>, Failure> {
    let tree = nodes(service, id).await?;
    Ok(tree
        .as_array()
        .is_some_and(|nodes| !nodes.is_empty())
        .then_some(tree))
}

async fn observe(
    service: &Tandem,
    window: &Window,
    file: &std::fs::File,
    include_tree: bool,
) -> Result<serde_json::Value, Failure> {
    service.capture_window(window.id, Fd::from(file)).await?;
    let updated = windows(service, &window.handle)
        .await?
        .into_iter()
        .find(|current| current.id == window.id);
    let mut details = describe(updated.as_ref().unwrap_or(window));
    details["sketch"] = service.sketch(window.id).await?.into();
    details["pointed"] = service.pointed(window.id).await?.into();
    details["nodes"] = if include_tree {
        nodes(service, window.id).await?
    } else {
        serde_json::json!([])
    };
    Ok(details)
}

async fn point(at: At) -> Result<(Tandem, u64, f64, f64), Failure> {
    let tandem = connection(at.window.handle()).await?;
    let window = at.window.resolve(&tandem).await?;
    Ok((tandem, window.id, at.x, at.y))
}

async fn dispatch(action: Action) -> Result<(), Failure> {
    match action {
        Action::Mcp => mcp::serve().await,
        Action::Observe { ref window } | Action::Inspect { ref window } => {
            let inspect_only = matches!(action, Action::Inspect { .. });
            let service = connection(window.handle()).await?;
            let window = window.resolve(&service).await?;
            if inspect_only && let Some(tree) = inspect(&service, window.id).await? {
                println!("{tree}");
                return Ok(());
            }
            let output = Output::create(None, "observe")?;
            let result = observe(&service, &window, &output.file, !inspect_only).await;
            let (path, mut info) = output.finish(result)?;
            info["image"] = path.display().to_string().into();
            println!("{info}");
            Ok(())
        }
        Action::List {
            handle,
            json,
            desktop,
        } => {
            if desktop {
                connect_session().await?.request_desktop().await?;
            }
            list(handle.as_deref(), json).await
        }
        Action::Capture { window, output } => {
            let tandem = connection(window.handle()).await?;
            let window = window.resolve(&tandem).await?;
            capture(output, &format!("window-{}", window.id), async |fd| {
                tandem.capture_window(window.id, fd).await
            })
            .await
        }
        Action::Screen { handle, output } => {
            if handle
                .as_deref()
                .is_some_and(|h| target::is_handle(h) && !offscreen::is_running(h))
            {
                return Err(Failure("Use capture for a native workspace window".into()));
            }
            let tandem = connection(handle.as_deref()).await?;
            capture(output, "screen", async |fd| tandem.capture_screen(fd).await).await
        }
        Action::Run {
            here,
            nested,
            shared,
            size,
            wait_window,
            timeout,
            log,
            command,
        } => {
            let handle = run(
                here,
                !here && !nested,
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

async fn draw(
    target: target::Target,
    kind: &str,
    points: Vec<i32>,
    text: &str,
) -> Result<(), Failure> {
    let service = connection(target.handle()).await?;
    Ok(service
        .draw(target.resolve(&service).await?.id, kind, points, text)
        .await?)
}

async fn mark(target: &target::Target, area: (i32, i32, i32, i32)) -> Result<(), Failure> {
    let service = connection(target.handle()).await?;
    Ok(service
        .mark(target.resolve(&service).await?.id, area)
        .await?)
}

async fn interact(action: Action) -> Result<(), Failure> {
    match action {
        Action::List { .. }
        | Action::Run { .. }
        | Action::Inspect { .. }
        | Action::Mcp
        | Action::Observe { .. }
        | Action::Capture { .. }
        | Action::Screen { .. } => Err(Failure("Expected a window interaction".into())),
        Action::Stop { handle } => Ok(connection(Some(&handle)).await?.stop(&handle).await?),
        Action::Finish { handles } => {
            for handle in &handles {
                connection(Some(handle)).await?.stop(handle).await?;
            }
            Ok(connect_session().await?.finish().await?)
        }
        Action::Handoff { ref window } | Action::Return { ref window } => {
            let service = connection(window.handle()).await?;
            Ok(service
                .handoff(
                    match window {
                        target::Target::Id(id) => *id,
                        _ => window.resolve(&service).await?.id,
                    },
                    matches!(action, Action::Handoff { .. }),
                )
                .await?)
        }
        Action::Focus { window } => {
            let service = connection(window.handle()).await?;
            Ok(service.focus(window.resolve(&service).await?.id).await?)
        }
        Action::Circle {
            window,
            x,
            y,
            to_x,
            to_y,
        } => draw(window, "circle", vec![x, y, to_x, to_y], "").await,
        Action::Arrow {
            window,
            x,
            y,
            to_x,
            to_y,
        } => draw(window, "arrow", vec![x, y, to_x, to_y], "").await,
        Action::Stroke { window, points } => draw(window, "stroke", points, "").await,
        Action::Label { window, x, y, text } => draw(window, "label", vec![x, y], &text).await,
        Action::Color { rgb } => Ok(connect_session().await?.color(rgb).await?),
        Action::Caption {
            text,
            window,
            above,
            at,
        } => match window {
            Some(target) => draw(target, if above { "above" } else { "inside" }, at, &text).await,
            None => Ok(connect_session().await?.caption(&text, &at).await?),
        },
        Action::Say { window, text } => draw(window, "say", Vec::new(), &text).await,
        Action::Mark {
            window,
            x,
            y,
            width,
            height,
        } => mark(&window, (x, y, width, height)).await,
        Action::Clear { window } => mark(&window, (0, 0, 0, 0)).await,
        Action::Activate { window, id } => {
            let service = connection(window.handle()).await?;
            let window = window.resolve(&service).await?;
            let tree = nodes(&service, window.id).await?;
            let [x, y, w, h] = tree
                .as_array()
                .and_then(|nodes| nodes.iter().find(|n| n["id"] == id && n["click"] == true))
                .and_then(|n| serde_json::from_value::<[f64; 4]>(n["bounds"].clone()).ok())
                .ok_or_else(|| Failure("Control unavailable. Observe the window again.".into()))?;
            Ok(service
                .click(window.id, x + w / 2., y + h / 2., 1, 1)
                .await?)
        }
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
            modifiers,
        } => {
            let (service, id, x, y) = point(at).await?;
            Ok(service
                .drag(id, x, y, to_x, to_y, button.number(), &modifiers)
                .await?)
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
