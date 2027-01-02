use gio::{Application, ApplicationFlags, glib, prelude::*};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::rc::Rc;
use std::thread;

use crate::{App, Sender, run_independent};

#[derive(Serialize, Deserialize)]
struct Launch {
    args: Vec<String>,
    token: Option<String>,
}

pub fn run<Handler: FnMut(&str, &str) + 'static>(
    app: App<'static>,
    size: (u32, u32),
    interface: adler::shell::Interface,
    args: Vec<String>,
    start: impl FnOnce(Sender, Vec<String>) -> Handler + Send + 'static,
    activate: fn(&Sender, Vec<String>),
) -> Result<(), adler::shell::Error> {
    let slug = app.slug;
    let preview = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    let suffix = if preview {
        ".preview"
    } else if luft_policy::kiosk_unlocked(rustix::process::getuid().as_raw()) {
        ".administrator"
    } else {
        ""
    };
    let id = format!("com.lantharos.{slug}{suffix}");
    let application = Application::new(Some(&id), ApplicationFlags::HANDLES_COMMAND_LINE);
    let (send, receive) = async_channel::unbounded::<Launch>();
    let window = RefCell::new(Some((app, start, receive, interface)));
    let failure = Rc::new(RefCell::new(None));
    let error = failure.clone();
    application.connect_command_line(move |application, command| {
        let Some(launch) = command
            .arguments()
            .get(1)
            .and_then(|arg| serde_json::from_slice::<Launch>(arg.as_encoded_bytes()).ok())
        else {
            return glib::ExitCode::FAILURE;
        };
        let Some((app, start, receive, interface)) = window.take() else {
            return if send.try_send(launch).is_ok() {
                glib::ExitCode::SUCCESS
            } else {
                glib::ExitCode::FAILURE
            };
        };
        let hold = application.hold();
        let (finished, completion) = async_channel::bounded(1);
        thread::spawn(move || {
            let result = run_independent(app, None, size, interface, move |out| {
                if let Some(token) = launch.token {
                    out.present(Some(token));
                }
                let handler = start(out.clone(), launch.args);
                glib::spawn_future_local(async move {
                    while let Ok(next) = receive.recv().await {
                        activate(&out, next.args);
                        out.present(next.token);
                    }
                });
                handler
            });
            let _ = finished.try_send(result);
        });
        let error = error.clone();
        glib::spawn_future_local(async move {
            error.replace(
                completion
                    .recv()
                    .await
                    .map_err(adler::shell::Error::from)
                    .and_then(|result| result)
                    .err(),
            );
            drop(hold);
        });
        glib::ExitCode::SUCCESS
    });
    let launch = Launch {
        args,
        token: std::env::var("XDG_ACTIVATION_TOKEN").ok(),
    };
    if application.run_with_args(&[slug, &serde_json::to_string(&launch)?])
        != glib::ExitCode::SUCCESS
    {
        return Err(format!("{slug} could not accept the launch").into());
    }
    failure.take().map_or(Ok(()), Err)
}
