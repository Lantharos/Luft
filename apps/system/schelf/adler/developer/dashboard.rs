use luft_native::text::markdown;
use schelf_core::store::invited;
use schelf_publish::client::{
    Dashboard, Error, STORE_ORIGIN, approval_of, cancel_approval, request_approval,
};
use serde_json::{Value, json};

/// The store the developer view talks to. Debug builds take another one from
/// `SCHELF_API`, as the schelf command does, to develop against a stand-in.
fn store_origin() -> String {
    #[cfg(debug_assertions)]
    if let Ok(origin) = std::env::var("SCHELF_API") {
        return origin.trim_end_matches('/').to_owned();
    }
    STORE_ORIGIN.to_owned()
}

fn call(arg: &Value, token: &str) -> Result<Value, Error> {
    let origin = store_origin();
    let api = Dashboard::new(&origin, token);
    let field = |key: &str| arg[key].as_str().unwrap_or_default();
    let id = field("id");
    let sub = field("item");
    let channel = field("channel");
    let reply = match field("view") {
        "publishers" => api.account(),
        "projects" => api.apps(id),
        "members" => api.members(id),
        "tools" => api.tools(id),
        "verification" => api.verification(id),
        "namespaces" => api.namespaces(id),
        "domain" => api.publisher_domain(id),
        "project" => api.app(id),
        "stats" => api.stats(id, field("days")),
        "releases" => api.releases(id),
        "release" => api.release(id, sub),
        "people" => api.channel_access(id, channel),
        "checkDomain" => api.check_publisher_domain(id),
        "checkProject" => api.check_domain(id),
        "revokeMember" => api.revoke_invite(id, sub),
        "revokeToken" => api.revoke_channel_token(id, channel, sub),
        "uninvite" => api.uninvite(id, channel, sub),
        "promote" => api.promote(id, sub, channel),
        "approval" => approval_of(&origin, token, id),
        "cancel" => cancel_approval(&origin, token, id),
        "rollout"
            if matches!(
                arg["change"]["action"].as_str(),
                Some("pause" | "resume" | "all" | "set")
            ) =>
        {
            api.rollout(id, sub, &arg["change"])
        }
        "ask"
            if matches!(
                arg["action"]["type"].as_str(),
                Some(
                    "release.rollback"
                        | "release.inside-luft"
                        | "channel.invite"
                        | "member.invite"
                        | "member.role"
                        | "member.remove"
                        | "publisher.domain"
                )
            ) =>
        {
            request_approval(&origin, token, std::slice::from_ref(&arg["action"]))
        }
        _ => return Err(Error::failure(luft_software::http::missing())),
    }?;
    let mut value = reply.value;
    if let Some(notes) = value["notes"].as_str() {
        value["notes"] = json!(markdown(notes));
    }
    Ok(value)
}

pub fn request(arg: &Value) -> Value {
    let mut reply = match invited::token() {
        Ok(Some(token)) => match call(arg, &token) {
            Ok(data) => json!({"data":data}),
            Err(Error::Unreachable(_)) => json!({"state":"offline"}),
            Err(error) if error.status() == Some(401) => match invited::signed_out() {
                Ok(()) => json!({"state":"signed-out"}),
                Err(error) => json!({"error":error}),
            },
            Err(error) => json!({"error":error.message()}),
        },
        Ok(None) => json!({"state":"signed-out"}),
        Err(error) => json!({"error":error}),
    };
    reply["request"] = arg["request"].clone();
    reply
}
