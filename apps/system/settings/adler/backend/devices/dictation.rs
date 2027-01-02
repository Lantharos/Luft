use std::pin::pin;

use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use settings_lib::dictation::{self, Overview, client};

use super::super::{following, outside};

/// The models that write down speech, unless dictation isn’t installed.
static DICTATION: Topic<Option<Overview>> = Topic::new("dictation");

pub async fn follow(app: &App) {
    following(app, &DICTATION, async {
        let mut changes = pin!(client::changes().await?);
        loop {
            app.send(&DICTATION, &Some(client::overview().await?));
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

#[command]
async fn install_speech_model(model: String) -> Result<(), String> {
    client::install(&model).await
}

#[command]
async fn cancel_speech_model(model: String) -> Result<(), String> {
    client::cancel_install(&model).await
}

#[command]
async fn remove_speech_model(model: String) -> Result<(), String> {
    client::remove(&model).await
}

/// Opens the page of who makes a model.
#[command]
async fn open_model_page(app: App, url: String) -> Result<(), String> {
    dictation::open_homepage(&url, app.activation_token().await.as_deref())
}

pub fn dictation(app: Builder) -> Builder {
    app.commands(outside(commands![
        install_speech_model,
        cancel_speech_model,
        remove_speech_model,
        open_model_page,
    ]))
    .topics(topics![DICTATION])
}
