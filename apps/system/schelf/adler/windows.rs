use std::cell::RefCell;
use std::path::Path;
use std::rc::Rc;
use std::thread;

use gio::{Application, ApplicationFlags, glib, prelude::*};
use schelf_lib::{Installing, Launch};

static SCHELF: luft_i18n::Localizer = luft_i18n::localizer!(
    "../system/schelf/locales",
    ["schelf", "pages", "install", "developer"]
);

static EXTENSIONS: luft_i18n::Localizer = luft_i18n::localizer!(
    "../system/settings/locales",
    ["personalization", "settings"]
);

struct Activation {
    page: Option<String>,
    token: Option<String>,
}

type Main = Rc<RefCell<Option<async_channel::Sender<Activation>>>>;

pub fn run() -> Result<(), adler::shell::Error> {
    let preview = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    let Some(launch) = Launch::current(preview) else {
        return Ok(());
    };
    let id = if preview {
        "com.lantharos.schelf.preview"
    } else {
        "com.lantharos.schelf"
    };
    let app = Application::new(Some(id), ApplicationFlags::HANDLES_COMMAND_LINE);
    let main = Main::default();
    app.connect_command_line(move |app, command| {
        let Some(request) = command
            .arguments()
            .get(1)
            .and_then(|arg| serde_json::from_slice::<Launch>(arg.as_encoded_bytes()).ok())
        else {
            return glib::ExitCode::FAILURE;
        };
        let show_main = request.page.is_some() || request.installers.is_empty();
        let mut token = request.token;
        for installer in request.installers {
            let focus = if show_main { None } else { token.take() };
            open(app, preview, Some(installer), focus, None);
        }
        if show_main {
            let activation = Activation {
                page: request.page,
                token,
            };
            let mut running = main.borrow_mut();
            if let Some(sender) = running.as_ref().filter(|sender| !sender.is_closed()) {
                let _ = sender.try_send(activation);
            } else {
                let (sender, receiver) = async_channel::unbounded();
                let _ = sender.try_send(activation);
                *running = Some(sender);
                open(app, preview, None, None, Some(receiver));
            }
        }
        glib::ExitCode::SUCCESS
    });
    let args = ["schelf", &serde_json::to_string(&launch)?];
    if app.run_with_args(&args) != glib::ExitCode::SUCCESS {
        return Err("Schelf could not accept the launch".into());
    }
    Ok(())
}

fn open(
    app: &Application,
    preview: bool,
    installer: Option<Installing>,
    token: Option<String>,
    activations: Option<async_channel::Receiver<Activation>>,
) {
    let hold = app.hold();
    let (finished, completion) = async_channel::bounded(1);
    thread::spawn(move || {
        let role = installer.as_ref().map(|file| adler::shell::Role::Toplevel {
            min_size: (0, 0),
            title: Path::new(&file.path)
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            app_id: "com.lantharos.schelf.parcel".into(),
            tag: None,
        });
        let size = if installer.is_some() {
            (496, 396)
        } else {
            (1240, 860)
        };
        let close = activations.clone();
        let result = crate::run_independent(
            crate::App {
                slug: "schelf",
                title: "Schelf".into(),
                catalogs: &[&SCHELF, &EXTENSIONS],
            },
            role,
            size,
            adler::shell::interface!("schelf"),
            move |out| {
                if let Some(token) = token {
                    out.present(Some(token));
                }
                if let Some(receiver) = activations {
                    glib::spawn_future_local(activate(out.clone(), receiver));
                }
                super::start(out, installer, preview)
            },
        );
        if let Some(receiver) = close {
            receiver.close();
        }
        super::finish();
        let _ = finished.try_send(result);
    });
    glib::spawn_future_local(async move {
        if let Ok(Err(error)) = completion.recv().await {
            eprintln!("Schelf could not show the window: {error}");
        }
        drop(hold);
    });
}

async fn activate(out: crate::Sender, receiver: async_channel::Receiver<Activation>) {
    let mut first = true;
    while let Ok(activation) = receiver.recv().await {
        if !first || activation.token.is_some() {
            out.present(activation.token);
        }
        first = false;
        if let Some(page) = activation.page
            && let Some(route) = page.strip_prefix("schelf:")
            && let Ok(target) = percent_encoding::percent_decode_str(route).decode_utf8()
        {
            out.send("schelf.route", &serde_json::json!({"target":target}));
        }
    }
}
