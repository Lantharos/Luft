use luft_app::dbus::explain;
use luft_app::{Commands, Empty, Events};
use luft_security_keys::{SignInChange, outcome, service};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::DynamicType;
use zbus::proxy::MethodFlags;
use zbus::zvariant::DynamicDeserialize;

type Listed = Vec<(String, String)>;

#[derive(Serialize, Type)]
struct SignInEnrolled {
    id: String,
    name: String,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct SignInMethods {
    security_keys: Vec<SignInEnrolled>,
    smart_cards: Vec<SignInEnrolled>,
    password: bool,
    can_turn_off_password: bool,
}

#[derive(Serialize, Type)]
struct FoundSmartCard {
    found: bool,
    name: String,
}

#[derive(Deserialize, Type)]
struct SignInPin {
    pin: String,
}

#[derive(Deserialize, Type)]
struct SignInId {
    id: String,
}

#[derive(Deserialize, Type)]
struct PasswordSignIn {
    allowed: bool,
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

async fn methods(Empty {}: Empty) -> Result<SignInMethods, String> {
    let (keys, cards, password, can_turn_off_password): (Listed, Listed, bool, bool) =
        call("Methods", &())
            .await
            .map_err(|error| explain(&error))?;
    let listed = |entries: Listed| {
        entries
            .into_iter()
            .map(|(id, name)| SignInEnrolled { id, name })
            .collect()
    };
    Ok(SignInMethods {
        security_keys: listed(keys),
        smart_cards: listed(cards),
        password,
        can_turn_off_password,
    })
}

async fn find_card(Empty {}: Empty) -> Result<FoundSmartCard, String> {
    let (found, name) = call("FindSmartCard", &())
        .await
        .map_err(|error| explain(&error))?;
    Ok(FoundSmartCard { found, name })
}

async fn add_key(pin: String) -> zbus::Result<String> {
    call("AddSecurityKey", &pin).await
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    luft_security_keys::register(window, events, add_key)
        .command_async("sign_in_methods", methods)
        .command_async("sign_in_remove_key", |SignInId { id }| async move {
            change::<()>("RemoveSecurityKey", &id).await
        })
        .command_async("sign_in_find_card", find_card)
        .command_async("sign_in_add_card", |SignInPin { pin }| async move {
            change::<String>("AddSmartCard", &pin).await
        })
        .command_async("sign_in_remove_card", |SignInId { id }| async move {
            change::<()>("RemoveSmartCard", &id).await
        })
        .command_async(
            "sign_in_set_password",
            |PasswordSignIn { allowed }| async move {
                change::<()>("SetPasswordSignIn", &allowed).await
            },
        )
}
