use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use schelf_lib::extensions::{self, Extension, ExtensionShortcutChange};

use super::following;

/// The desktop’s extensions, unless the desktop doesn’t run any.
static EXTENSIONS: Topic<Option<Vec<Extension>>> = Topic::new("extensions");

pub async fn follow(app: &App) {
    following(app, &EXTENSIONS, async {
        let proxy = extensions::proxy().await?;
        let mut changes = proxy
            .receive_signal("ExtensionsChanged")
            .await
            .map_err(luft_dbus::failed)?;
        loop {
            app.send(&EXTENSIONS, &Some(extensions::list().await?));
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

/// Gives an extension’s shortcut other keys, or the ones it came with.
#[command]
async fn set_extension_shortcut(change: ExtensionShortcutChange) -> Result<(), String> {
    extensions::set_shortcut(change).await
}

pub fn extensions(app: Builder) -> Builder {
    app.commands(super::outside(commands![set_extension_shortcut]))
        .topics(topics![EXTENSIONS])
}
