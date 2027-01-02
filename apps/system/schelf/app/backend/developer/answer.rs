use adler::{App, Type, blocking};
use schelf_core::store::invited;
use schelf_publish::client::{Dashboard, Error, Json, STORE_ORIGIN};
use serde::Serialize;
use serde::de::{DeserializeOwned, IgnoredAny};

use super::super::{account, preview};

/// What came of asking the store.
#[derive(Serialize, Type)]
#[serde(tag = "state", content = "data", rename_all = "camelCase")]
pub enum Answer<T> {
    Answered(T),
    /// The store can't be reached, so what was there before still counts.
    Offline,
    SignedOut,
}

/// The store the developer pages talk to. Debug builds take another one from `SCHELF_API`, as the
/// `schelf` command does, to develop against a stand-in.
fn origin() -> String {
    #[cfg(debug_assertions)]
    if let Ok(origin) = std::env::var("SCHELF_API") {
        return origin.trim_end_matches('/').to_owned();
    }
    STORE_ORIGIN.to_owned()
}

fn answer<T: DeserializeOwned>(
    request: impl FnOnce(&Dashboard) -> Result<Json, Error>,
) -> Result<Answer<T>, String> {
    let Some(token) = invited::token()? else {
        return Ok(Answer::SignedOut);
    };
    match request(&Dashboard::new(&origin(), &token)) {
        Ok(reply) => serde_json::from_value(reply.value)
            .map(Answer::Answered)
            .map_err(|error| error.to_string()),
        Err(Error::Unreachable(_)) => Ok(Answer::Offline),
        Err(error) if error.status() == Some(401) => {
            invited::signed_out()?;
            Ok(Answer::SignedOut)
        }
        Err(error) => Err(error.message()),
    }
}

/// Asks the store as the person who is signed in, and makes something of what it says.
pub async fn ask_for<Sent: DeserializeOwned, T: Send + 'static>(
    app: &App,
    request: impl FnOnce(&Dashboard) -> Result<Json, Error> + Send + 'static,
    read: impl FnOnce(Sent) -> T + Send + 'static,
) -> Result<Answer<T>, String> {
    preview::refuse()?;
    let answer = blocking(move || {
        Ok::<_, String>(match answer(request)? {
            Answer::Answered(sent) => Answer::Answered(read(sent)),
            Answer::Offline => Answer::Offline,
            Answer::SignedOut => Answer::SignedOut,
        })
    })
    .await?;
    if matches!(answer, Answer::SignedOut) {
        account::look_again(app);
    }
    Ok(answer)
}

/// Asks the store as the person who is signed in.
pub async fn ask<T: DeserializeOwned + Send + 'static>(
    app: &App,
    request: impl FnOnce(&Dashboard) -> Result<Json, Error> + Send + 'static,
) -> Result<Answer<T>, String> {
    ask_for(app, request, |sent| sent).await
}

/// Has the store change something.
pub async fn tell(
    app: &App,
    request: impl FnOnce(&Dashboard) -> Result<Json, Error> + Send + 'static,
) -> Result<Answer<()>, String> {
    ask_for(app, request, |_: IgnoredAny| ()).await
}
