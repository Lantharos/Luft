use adler::{App, Builder, Topic, Type, topics};
use gio::glib;
use luft_policy::{Follow, Policy};
use serde::Serialize;
use settings_lib::hardware::{self, Hardware};
use settings_lib::{Confinement, confinement};

use super::preview;

/// This computer and who uses it.
static COMPUTER: Topic<Computer> = Topic::new("computer").from_setup();
/// What the computer has that a page is about.
static HARDWARE: Topic<Hardware> = Topic::new("hardware");
/// What an organization decided.
static POLICY: Topic<Rules> = Topic::new("policy").from_setup();

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct Computer {
    name: String,
    /// The system it runs, with its version.
    os: Option<String>,
    /// The person’s own name.
    user: String,
    login: String,
    screen_reader: bool,
    /// Nothing outside the window may change.
    preview: bool,
}

#[derive(Serialize, Type)]
struct Rules {
    #[serde(flatten)]
    policy: Policy,
    /// Whether this account only gets the apps chosen for it.
    limited: bool,
}

fn publish(app: &App, policy: &Policy) {
    let limited = matches!(confinement(), Some(Confinement::OneApp));
    app.send(
        &POLICY,
        &Rules {
            policy: policy.clone(),
            limited,
        },
    );
}

fn follow_policy(app: App) {
    let Ok(mut updates) = Follow::start() else {
        return publish(&app, &Policy::load());
    };
    publish(&app, updates.current());
    adler::spawn(async move {
        while let Ok(policy) = updates.changed().await {
            publish(&app, policy);
        }
    });
}

pub fn computer(app: Builder) -> Builder {
    app.topics(topics![COMPUTER, HARDWARE, POLICY])
        .setup(|app| {
            app.send(
                &COMPUTER,
                &Computer {
                    name: glib::host_name().into(),
                    os: glib::os_info("PRETTY_NAME").map(Into::into),
                    user: glib::real_name().to_string_lossy().into_owned(),
                    login: glib::user_name().to_string_lossy().into_owned(),
                    screen_reader: glib::find_program_in_path("orca").is_some(),
                    preview: preview(),
                },
            );
            follow_policy(app.clone());
            if !preview() {
                adler::spawn(hardware::observe(move |state| app.send(&HARDWARE, &state)));
            }
            Ok(())
        })
}
