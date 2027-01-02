use adler::Type;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Owner,
    Admin,
    Developer,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum PublisherKind {
    Person,
    Organisation,
}

/// Someone or something that publishes in the store.
#[derive(Serialize, Deserialize, Type)]
pub struct Publisher {
    id: String,
    kind: PublisherKind,
    name: String,
    logo: Option<String>,
    /// What the person who is signed in may do there.
    role: Role,
}

#[derive(Deserialize)]
pub struct SignedIn {
    pub publishers: Vec<Publisher>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Member {
    user_id: String,
    name: String,
    email: String,
    role: Role,
    joined_at: String,
}

/// An invitation to a publisher, by email address or GitHub name.
#[derive(Serialize, Deserialize, Type)]
pub struct MemberInvite {
    id: String,
    email: Option<String>,
    github: Option<String>,
    role: Role,
    invited_by: Option<String>,
    expires_at: String,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Members {
    members: Vec<Member>,
    invites: Vec<MemberInvite>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct ChannelInvite {
    id: String,
    email: String,
    invited_by: String,
    created_at: String,
}

/// Something that downloads from a channel one has to be invited to.
#[derive(Serialize, Deserialize, Type)]
pub struct ChannelToken {
    id: String,
    name: String,
    last_used_at: Option<String>,
    #[serde(skip_serializing)]
    #[specta(skip)]
    revoked_at: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct ChannelAccess {
    channel: String,
    invites: Vec<ChannelInvite>,
    tokens: Vec<ChannelToken>,
}

impl ChannelAccess {
    /// Without the tokens that were revoked.
    pub fn in_use(mut self) -> Self {
        self.tokens.retain(|token| token.revoked_at.is_none());
        self
    }
}
