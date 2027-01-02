use adler::{App, Builder, Topic, blocking, topics};
use settings_lib::layouts::{self, Layout};
use settings_lib::methods::{self, InputMethod};

use super::super::folders::Followed;

/// The layouts a keyboard can have.
static KEYBOARD_LAYOUTS: Topic<[Layout]> = Topic::new("keyboard-layouts");
/// The other ways to type, such as for Japanese.
static INPUT_METHODS: Topic<[InputMethod]> = Topic::new("input-methods");

pub async fn follow(app: &App) {
    let folders = layouts::user_folder()
        .into_iter()
        .chain([methods::COMPONENTS.into()])
        .collect();
    let folders = Followed::new(folders, 0);
    loop {
        tokio::join!(
            async { app.send(&KEYBOARD_LAYOUTS, &blocking(layouts::all).await) },
            async { app.send(&INPUT_METHODS, &methods::all().await.unwrap_or_default()) },
        );
        folders.changed().await;
    }
}

pub fn keyboard(app: Builder) -> Builder {
    app.topics(topics![KEYBOARD_LAYOUTS, INPUT_METHODS])
}
