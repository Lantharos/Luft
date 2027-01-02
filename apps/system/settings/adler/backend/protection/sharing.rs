use adler::{App, Builder, Topic, command, commands, topics};
use settings_lib::protection::sharing::{self as shares, Shared};

use super::super::{following, outside};

/// Whether agents may use the computer, unless nothing lets them.
static TANDEM: Topic<Option<bool>> = Topic::new("tandem");
/// What sees the screen or uses the computer.
static SHARED: Topic<Option<Vec<Shared>>> = Topic::new("shared");

pub async fn follow(app: &App) {
    tokio::join!(
        following(
            app,
            &TANDEM,
            shares::observe_tandem(|allowed| app.send(&TANDEM, &Some(allowed))),
        ),
        following(
            app,
            &SHARED,
            shares::observe(|shared| app.send(&SHARED, &Some(shared))),
        ),
    );
}

/// Lets agents use the computer.
#[command]
async fn set_tandem(allowed: bool) -> Result<(), String> {
    shares::set_tandem(allowed).await
}

#[command]
async fn stop_sharing(id: String) -> Result<(), String> {
    shares::revoke(&id).await
}

pub fn sharing(app: Builder) -> Builder {
    app.commands(outside(commands![set_tandem, stop_sharing]))
        .topics(topics![TANDEM, SHARED])
}
