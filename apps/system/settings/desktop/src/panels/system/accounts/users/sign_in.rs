use luft_app::dbus::explain;
use luft_security_keys::{SignInChange, outcome, service};
use serde::Serialize;
use zbus::DynamicType;
use zbus::proxy::MethodFlags;
use zbus::zvariant::DynamicDeserialize;

type Listed = Vec<(String, String)>;
type ListedKeys = Vec<(String, String, bool, String)>;

#[derive(Serialize, specta::Type)]
struct SignInEnrolled {
    id: String,
    name: String,
}

/// Whether a key counts, must be added again so the organization can check its model, or
/// doesn't count under the organization's policy.
#[derive(Serialize, specta::Type)]
#[serde(rename_all = "kebab-case")]
enum KeyStanding {
    Counts,
    AddAgain,
    Refused,
}

impl KeyStanding {
    fn of(name: &str) -> Self {
        match name {
            "add-again" => Self::AddAgain,
            "refused" => Self::Refused,
            _ => Self::Counts,
        }
    }
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
struct SignInKey {
    id: String,
    name: String,
    lock_on_removal: bool,
    standing: KeyStanding,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignInMethods {
    security_keys: Vec<SignInKey>,
    smart_cards: Vec<SignInEnrolled>,
}

#[derive(Serialize, specta::Type)]
pub struct FoundSmartCard {
    found: bool,
    name: String,
}

async fn call<R: for<'d> DynamicDeserialize<'d>>(
    method: &str,
    body: &(impl Serialize + DynamicType),
) -> Result<R, zbus::Error> {
    service()
        .await?
        .call_with_flags::<_, _, R>(method, MethodFlags::ALLOW_INTERACTIVE_AUTH, body)
        .await
        .map(|reply| reply.expect("a method that answers"))
}

async fn change<R: for<'d> DynamicDeserialize<'d>>(
    method: &str,
    body: &(impl Serialize + DynamicType),
) -> Result<SignInChange, String> {
    outcome(call::<R>(method, body).await)
}

pub async fn methods() -> Result<SignInMethods, String> {
    let (keys, cards): (ListedKeys, Listed) = call("Methods", &())
        .await
        .map_err(|error| explain(&error))?;
    Ok(SignInMethods {
        security_keys: keys
            .into_iter()
            .map(|(id, name, lock_on_removal, standing)| SignInKey {
                id,
                name,
                lock_on_removal,
                standing: KeyStanding::of(&standing),
            })
            .collect(),
        smart_cards: cards
            .into_iter()
            .map(|(id, name)| SignInEnrolled { id, name })
            .collect(),
    })
}

/// Finds the card that's in a reader, waiting for one when there is none yet.
pub async fn wait_for_card() -> Result<FoundSmartCard, String> {
    loop {
        let (found, name) = call("WaitForSmartCard", &())
            .await
            .map_err(|error| explain(&error))?;
        if found {
            return Ok(FoundSmartCard { found, name });
        }
    }
}

async fn add_key(pin: String) -> zbus::Result<String> {
    call("AddSecurityKey", &pin).await
}

pub use luft_fingerprint as fingerprints;
pub use luft_security_keys::wait_for_key;

pub async fn enroll_key(
    pin: String,
    touch: impl Fn(u32) + Send + 'static,
) -> Result<SignInChange, String> {
    luft_security_keys::enroll(pin, add_key, touch).await
}

pub async fn remove_key(id: &str) -> Result<SignInChange, String> {
    change::<()>("RemoveSecurityKey", &(id,)).await
}
pub async fn set_lock(id: &str, lock: bool) -> Result<SignInChange, String> {
    change::<()>("SetLockOnRemoval", &(id, lock)).await
}
pub async fn add_card(pin: &str) -> Result<SignInChange, String> {
    change::<String>("AddSmartCard", &(pin,)).await
}
pub async fn remove_card(id: &str) -> Result<SignInChange, String> {
    change::<()>("RemoveSmartCard", &(id,)).await
}
