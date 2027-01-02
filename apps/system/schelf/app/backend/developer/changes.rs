use adler::{App, Type, command};
use schelf_publish::client::{approval_of, cancel_approval as cancel, request_approval};
use serde::{Deserialize, Serialize};

use super::answer::{Answer, ask, tell};
use super::types::approvals::Approval;
use super::types::people::Role;

/// Has the store look again at whether a publisher's domain is set up.
#[command]
pub async fn check_publisher_domain(app: App, publisher: String) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.check_publisher_domain(&publisher)).await
}

/// Has the store look again at whether a project's domain is set up.
#[command]
pub async fn check_project_domain(app: App, project: String) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.check_domain(&project)).await
}

/// Takes back an invitation to a publisher.
#[command]
pub async fn take_back_invite(
    app: App,
    publisher: String,
    invite: String,
) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.revoke_invite(&publisher, &invite)).await
}

/// Takes someone off a channel that needs an invitation.
#[command]
pub async fn uninvite(
    app: App,
    project: String,
    channel: String,
    invite: String,
) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.uninvite(&project, &channel, &invite)).await
}

/// Ends what a token can download.
#[command]
pub async fn revoke_token(
    app: App,
    project: String,
    channel: String,
    token: String,
) -> Result<Answer<()>, String> {
    tell(&app, move |api| {
        api.revoke_channel_token(&project, &channel, &token)
    })
    .await
}

/// Publishes a release on another channel too.
#[command]
pub async fn promote(
    app: App,
    project: String,
    release: String,
    channel: String,
) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.promote(&project, &release, &channel)).await
}

/// What to do with a release that goes out to more and more people.
#[derive(Serialize, Deserialize, Type)]
#[serde(tag = "action", rename_all = "lowercase")]
pub enum RolloutChange {
    Pause,
    Resume,
    All,
    Set { percent: u8 },
}

#[command]
pub async fn change_rollout(
    app: App,
    project: String,
    release: String,
    change: RolloutChange,
) -> Result<Answer<()>, String> {
    tell(&app, move |api| api.rollout(&project, &release, &change)).await
}

/// Who to invite to a publisher.
#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Invitee {
    Email(String),
    Github(String),
}

/// Something the person has to approve in the browser.
#[derive(Serialize, Deserialize, Type)]
#[serde(tag = "type")]
pub enum ApprovalAction {
    #[serde(rename = "release.rollback")]
    RollBack { app: String, release: String },
    #[serde(rename = "release.inside-luft")]
    RunInsideLuft { app: String, release: String },
    #[serde(rename = "channel.invite")]
    InviteToChannel {
        app: String,
        channel: String,
        email: String,
    },
    #[serde(rename = "member.invite")]
    InviteMember {
        publisher: String,
        role: Role,
        to: Invitee,
    },
    #[serde(rename = "member.role")]
    ChangeRole {
        publisher: String,
        user: String,
        role: Role,
    },
    #[serde(rename = "member.remove")]
    RemoveMember { publisher: String, user: String },
    #[serde(rename = "publisher.domain")]
    ChangeDomain {
        publisher: String,
        domain: Option<String>,
    },
}

/// Asks for something to be approved, on the page the answer names.
#[command]
pub async fn ask_approval(app: App, action: ApprovalAction) -> Result<Answer<Approval>, String> {
    let action = serde_json::to_value(action).map_err(|error| error.to_string())?;
    ask(&app, move |api| {
        request_approval(&api.api, &api.token, &[action])
    })
    .await
}

/// How an approval stands.
#[command]
pub async fn approval(app: App, id: String) -> Result<Answer<Approval>, String> {
    ask(&app, move |api| approval_of(&api.api, &api.token, &id)).await
}

/// Takes back an approval nobody decided yet.
#[command]
pub async fn cancel_approval(app: App, id: String) -> Result<Answer<Approval>, String> {
    ask(&app, move |api| cancel(&api.api, &api.token, &id)).await
}
