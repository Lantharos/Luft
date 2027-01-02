use adler::{App, Builder, Topic, command, commands, topics};
use settings_lib::login::{self as screen, LoginScreen};

use super::super::super::{following, outside};
use super::{people, pictures};

/// How the login screen looks, unless it can’t be changed.
static LOGIN_SCREEN: Topic<Option<LoginScreen>> = Topic::new("login-screen");

pub async fn follow(app: &App) {
    tokio::join!(
        people(app),
        following(
            app,
            &LOGIN_SCREEN,
            screen::observe(|screen| app.send(&LOGIN_SCREEN, &screen)),
        ),
    );
}

/// Lets the person pick one picture for everybody.
#[command]
async fn choose_login_wallpaper(app: App) -> adler::Result<bool> {
    let Some(picture) = app.choose_file(pictures(&screen::PICTURES)).await? else {
        return Ok(false);
    };
    screen::share_wallpaper(picture).await?;
    Ok(true)
}

/// Shows each person their own wallpaper.
#[command]
async fn clear_login_wallpaper() -> Result<(), String> {
    screen::change("ClearSharedWallpaper", &()).await
}

#[command]
async fn show_login_users(shown: bool) -> Result<(), String> {
    screen::change("SetShowUsers", &shown).await
}

#[command]
async fn hide_login_users(users: Vec<String>) -> Result<(), String> {
    screen::change("SetHiddenUsers", &users).await
}

#[command]
async fn set_login_session(session: String) -> Result<(), String> {
    screen::change("SetDefaultSession", &session).await
}

pub fn login(app: Builder) -> Builder {
    app.commands(outside(commands![
        choose_login_wallpaper,
        clear_login_wallpaper,
        show_login_users,
        hide_login_users,
        set_login_session,
    ]))
    .topics(topics![LOGIN_SCREEN])
}
