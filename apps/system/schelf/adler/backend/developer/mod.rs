mod answer;
pub mod changes;
mod types;

use adler::{App, command};

use answer::{Answer, ask, ask_for};
use types::people::{ChannelAccess, Members, Publisher, SignedIn};
use types::projects::{Domain, ListedProject, Project, Tool};
use types::releases::{Release, ReleaseSummary, Sent, Stats};
use types::verification::{Namespace, Verification};

/// The publishers the person who is signed in belongs to.
#[command]
pub async fn publishers(app: App) -> Result<Answer<Vec<Publisher>>, String> {
    ask_for(
        &app,
        |api| api.account(),
        |account: SignedIn| account.publishers,
    )
    .await
}

/// What a publisher has in the store.
#[command]
pub async fn projects(app: App, publisher: String) -> Result<Answer<Vec<ListedProject>>, String> {
    ask(&app, move |api| api.apps(&publisher)).await
}

#[command]
pub async fn members(app: App, publisher: String) -> Result<Answer<Members>, String> {
    ask(&app, move |api| api.members(&publisher)).await
}

/// The commands a publisher's projects install.
#[command]
pub async fn tools(app: App, publisher: String) -> Result<Answer<Vec<Tool>>, String> {
    ask(&app, move |api| api.tools(&publisher)).await
}

#[command]
pub async fn verification(app: App, publisher: String) -> Result<Answer<Verification>, String> {
    ask(&app, move |api| api.verification(&publisher)).await
}

#[command]
pub async fn namespaces(app: App, publisher: String) -> Result<Answer<Vec<Namespace>>, String> {
    ask(&app, move |api| api.namespaces(&publisher)).await
}

/// The domain a publisher's downloads are served from, unless it's the store's.
#[command]
pub async fn publisher_domain(
    app: App,
    publisher: String,
) -> Result<Answer<Option<Domain>>, String> {
    ask(&app, move |api| api.publisher_domain(&publisher)).await
}

#[command]
pub async fn project(app: App, project: String) -> Result<Answer<Project>, String> {
    ask(&app, move |api| api.app(&project)).await
}

/// How often a project was installed in the last days.
#[command]
pub async fn stats(app: App, project: String, days: u32) -> Result<Answer<Stats>, String> {
    ask(&app, move |api| api.stats(&project, &days.to_string())).await
}

#[command]
pub async fn releases(app: App, project: String) -> Result<Answer<Vec<ReleaseSummary>>, String> {
    ask(&app, move |api| api.releases(&project)).await
}

#[command]
pub async fn release(
    app: App,
    project: String,
    release: String,
) -> Result<Answer<Release>, String> {
    ask_for(
        &app,
        move |api| api.release(&project, &release),
        |sent: Sent| Release::from(sent),
    )
    .await
}

/// Who was invited to a channel, and the tokens that download from it.
#[command]
pub async fn people(
    app: App,
    project: String,
    channel: String,
) -> Result<Answer<ChannelAccess>, String> {
    ask_for(
        &app,
        move |api| api.channel_access(&project, &channel),
        ChannelAccess::in_use,
    )
    .await
}
