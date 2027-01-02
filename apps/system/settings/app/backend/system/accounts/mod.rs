mod calendars;
pub mod login;
mod online;
pub mod sign_in;

use adler::{App, Builder, FileDialog, Topic, command, commands, topics};
use luft_i18n::t;
use settings_lib::password::{self, PasswordOutcome};
use settings_lib::{L10N, PICTURES, Users};

use super::super::outside;

/// The people who use this computer.
static USERS: Topic<Option<Users>> = Topic::new("users");

/// Says who uses this computer.
pub async fn people(app: &App) {
    app.send(&USERS, &settings_lib::users().await.ok());
}

pub async fn follow(app: &App) {
    tokio::join!(
        people(app),
        online::follow(app),
        calendars::follow(app),
        sign_in::load(app),
    );
}

fn pictures(extensions: &[&str]) -> FileDialog {
    FileDialog::new()
        .title(t!(L10N, "desktop-picture-choose-title"))
        .filter(
            t!(L10N, "desktop-picture-filter"),
            extensions.iter().copied(),
        )
}

/// Lets the person pick a picture of themselves.
#[command]
async fn choose_picture(app: App) -> adler::Result {
    if let Some(picture) = app.choose_file(pictures(&PICTURES)).await? {
        settings_lib::set_picture(picture).await?;
        people(&app).await;
    }
    Ok(())
}

#[command]
async fn rename_user(app: App, name: String) -> Result<(), String> {
    settings_lib::rename_user(&name).await?;
    people(&app).await;
    Ok(())
}

/// Changes the person’s password, which needs the current one when there is one.
#[command]
async fn change_password(
    app: App,
    current: Option<String>,
    password: String,
) -> Result<PasswordOutcome, String> {
    let outcome = password::change(current.as_deref(), &password).await?;
    if matches!(outcome, PasswordOutcome::Changed) {
        people(&app).await;
    }
    Ok(outcome)
}

pub fn accounts(app: Builder) -> Builder {
    app.commands(outside(commands![
        choose_picture,
        rename_user,
        change_password
    ]))
    .topics(topics![USERS])
    .plugin(online::online)
    .plugin(calendars::calendars)
    .plugin(sign_in::sign_in)
    .plugin(login::login)
}
