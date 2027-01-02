use std::cell::RefCell;

use adler::{App, Builder, State, Topic, Type, command, commands, topics};
use serde::Serialize;
use settings_lib::about::systems::{self, OtherSystem};
use settings_lib::about::{
    self as details, About, Storage,
    problems::{self, Problem},
    report,
};
use settings_lib::erase;
use settings_lib::joining::{self, Joining, Member, Stick};
use settings_lib::security::hsi::{self, HostSecurity};
use tokio::sync::oneshot;

use super::super::{outside, preview};

/// What this computer is made of.
static ABOUT: Topic<ComputerDetails> = Topic::new("about");
/// How full the person’s drive is.
static STORAGE: Topic<Option<Storage>> = Topic::new("storage");
/// The times the computer stopped working by itself.
static PROBLEMS: Topic<[Problem]> = Topic::new("problems");
/// Who decides about this computer.
static MANAGEMENT: Topic<Management> = Topic::new("management");
/// What’s on a plugged-in stick that lets this computer join an organization.
static STICK: Topic<Option<Stick>> = Topic::new("stick");

#[derive(Serialize, Type)]
#[serde(untagged)]
enum ComputerDetails {
    Known(Box<About>),
    Unknown { error: String },
}

#[derive(Serialize, Type)]
struct Management {
    member: Option<Member>,
    erasable: bool,
}

async fn describe(app: &App) {
    let details = match details::about().await {
        Ok(about) => ComputerDetails::Known(Box::new(about)),
        Err(error) => ComputerDetails::Unknown { error },
    };
    app.send(&ABOUT, &details);
}

pub async fn storage(app: &App) {
    app.send(&STORAGE, &adler::blocking(details::storage).await);
}

pub async fn load(app: &App) {
    if preview() {
        return describe(app).await;
    }
    tokio::join!(
        describe(app),
        async {
            let (member, erasable) = tokio::join!(joining::current(), erase::erasable());
            app.send(
                &MANAGEMENT,
                &Management {
                    member: member.ok(),
                    erasable: erasable.unwrap_or(false),
                },
            );
        },
        async { app.send(&PROBLEMS, &adler::blocking(problems::problems).await) },
    );
}

#[command]
async fn rename_computer(app: App, name: String) -> Result<(), String> {
    details::rename(&name).await?;
    describe(&app).await;
    Ok(())
}

/// Opens the page to report a problem on.
#[command]
async fn report_problem(app: App) -> Result<(), String> {
    report::report(app.activation_token().await.as_deref()).await
}

/// How well the computer’s hardware protects it.
#[command]
async fn check_hardware() -> Result<Option<HostSecurity>, String> {
    hsi::read().await
}

#[command]
async fn open_disks(app: App) -> Result<(), String> {
    details::launch_disks("file:///", app.activation_token().await.as_deref())
}

/// The other systems installed on this computer.
#[command]
async fn find_other_systems() -> Result<Vec<OtherSystem>, String> {
    systems::list().await
}

/// Opens Disks where another system can be removed.
#[command]
async fn remove_other_system(app: App, id: String) -> Result<(), String> {
    systems::remove(&id, app.activation_token().await.as_deref())
}

/// Ends once Settings stops looking for sticks.
#[derive(Default)]
struct Looking(RefCell<Option<oneshot::Sender<()>>>);

/// Looks for a stick with an organization’s file on it, until [`stop_looking_for_sticks`].
#[command]
fn look_for_sticks(app: App, looking: State<Looking>) {
    app.send(&STICK, &None);
    let (stop, stopped) = oneshot::channel();
    looking.0.replace(Some(stop));
    adler::spawn(async move {
        tokio::join!(
            joining::watch(|stick| app.send(&STICK, &stick), stopped),
            async {
                if let Ok(stick) = joining::on_sticks().await {
                    app.send(&STICK, &stick);
                }
            },
        );
    });
}

#[command]
fn stop_looking_for_sticks(looking: State<Looking>) {
    looking.0.take();
}

/// What an organization’s code stands for.
#[command]
async fn read_join_code(code: String) -> Result<Joining, String> {
    joining::from_code(&code).await
}

#[command]
async fn join_organization(text: String) -> Result<(), String> {
    joining::join(&text).await
}

/// Leaves the organization with the file it gave; false when none was chosen.
#[command]
async fn leave_organization(title: String, files: String) -> Result<bool, String> {
    joining::leave(&title, &files).await
}

/// Deletes everything on this computer with the next restart.
#[command]
async fn erase_computer() -> Result<(), String> {
    erase::erase().await
}

pub fn computer(app: Builder) -> Builder {
    app.commands(outside(commands![
        rename_computer,
        report_problem,
        check_hardware,
        open_disks,
        find_other_systems,
        remove_other_system,
        look_for_sticks,
        stop_looking_for_sticks,
        read_join_code,
        join_organization,
        leave_organization,
        erase_computer,
    ]))
    .topics(topics![ABOUT, STORAGE, PROBLEMS, MANAGEMENT, STICK])
    .setup(|app| {
        app.manage(Looking::default());
        Ok(())
    })
}
