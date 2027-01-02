use std::pin::pin;
use std::time::Duration;

use futures_util::{Stream, StreamExt, stream};
use inotify::{Inotify, WatchMask};
use luft_app::dbus::{self, error_name, explain};
use serde::Serialize;
use specta::Type;
use zbus::message::Type as MessageType;
use zbus::{MatchRule, MessageStream, Proxy};

pub const SERVICE: &str = "com.lantharos.SignIn1";
pub const PATH: &str = "/com/lantharos/SignIn1";
const ERRORS: &str = "com.lantharos.SignIn1.Error.";
const DEVICES: &str = "/dev";
const HID_DEVICE: &str = "hidraw";
const EVENT_BUFFER: usize = 4096;
const WAIT_FOR_TOUCH: Duration = Duration::from_secs(300);

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FoundSecurityKey {
    found: bool,
    has_pin: bool,
    checks_fingerprints: bool,
}

/// Why adding or changing failed, for the page to say in its own words.
#[derive(Serialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum SignInRefusal {
    NotAuthorized,
    NoKey,
    NoCard,
    WrongPin,
    Blocked,
    PinTooSimple,
    TimedOut,
    AlreadyEnrolled,
    KeyNotAllowed,
    KeyUnverified,
    KeyCompromised,
    Managed,
    Failed,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase", tag = "outcome", content = "refusal")]
pub enum SignInChange {
    Done,
    Refused(SignInRefusal),
}

fn refusal(error: &zbus::Error) -> Option<SignInRefusal> {
    let name = error_name(error)?;
    Some(match name.strip_prefix(ERRORS)? {
        "NotAuthorized" => SignInRefusal::NotAuthorized,
        "NoKey" => SignInRefusal::NoKey,
        "NoCard" => SignInRefusal::NoCard,
        "WrongPin" => SignInRefusal::WrongPin,
        "Blocked" => SignInRefusal::Blocked,
        "PinTooSimple" => SignInRefusal::PinTooSimple,
        "TimedOut" => SignInRefusal::TimedOut,
        "AlreadyEnrolled" => SignInRefusal::AlreadyEnrolled,
        "KeyNotAllowed" => SignInRefusal::KeyNotAllowed,
        "KeyUnverified" => SignInRefusal::KeyUnverified,
        "KeyCompromised" => SignInRefusal::KeyCompromised,
        "Managed" => SignInRefusal::Managed,
        _ => SignInRefusal::Failed,
    })
}

/// What a change to how someone signs in came to, with the sign-in
/// service's refusals told apart from errors on the way.
pub fn outcome<T>(result: zbus::Result<T>) -> Result<SignInChange, String> {
    match result {
        Ok(_) => Ok(SignInChange::Done),
        Err(error) => refusal(&error)
            .map(SignInChange::Refused)
            .ok_or_else(|| explain(&error)),
    }
}

pub async fn service() -> zbus::Result<Proxy<'static>> {
    Proxy::new(
        dbus::system().await.map_err(zbus::Error::Failure)?,
        SERVICE,
        PATH,
        SERVICE,
    )
    .await
}

async fn plugged() -> zbus::Result<(bool, bool, bool)> {
    service()
        .await?
        .call::<_, _, (bool, bool, bool)>("FindSecurityKey", &())
        .await
}

/// Whether a key that can sign in is plugged in right now.
pub async fn plugged_in() -> bool {
    plugged().await.is_ok_and(|(found, _, _)| found)
}

pub async fn find() -> Result<FoundSecurityKey, String> {
    let (found, has_pin, checks_fingerprints) = plugged().await.map_err(|error| explain(&error))?;
    Ok(FoundSecurityKey {
        found,
        has_pin,
        checks_fingerprints,
    })
}

/// Tells when a device a key could be was plugged in or became ready.
fn arrivals() -> std::io::Result<impl Stream<Item = ()>> {
    let inotify = Inotify::init()?;
    inotify
        .watches()
        .add(DEVICES, WatchMask::CREATE | WatchMask::ATTRIB)?;
    let events = inotify.into_event_stream([0; EVENT_BUFFER])?;
    Ok(events.filter_map(async |event| {
        event
            .ok()?
            .name?
            .to_string_lossy()
            .starts_with(HID_DEVICE)
            .then_some(())
    }))
}

/// Finds the key that's plugged in, waiting for one when there is none yet.
pub async fn wait_for_key() -> Result<FoundSecurityKey, String> {
    let arrivals = arrivals().map_err(|error| error.to_string())?;
    let mut looks = pin!(stream::iter([()]).chain(arrivals));
    while looks.next().await.is_some() {
        let key = find().await?;
        if key.found {
            return Ok(key);
        }
    }
    Err("Couldn't watch for security keys".to_owned())
}

async fn touches() -> zbus::Result<MessageStream> {
    let rule = MatchRule::builder()
        .msg_type(MessageType::Signal)
        .sender(SERVICE)
        .interface(SERVICE)
        .member("TouchSecurityKey")
        .build()?;
    let system = dbus::system().await.map_err(zbus::Error::Failure)?;
    MessageStream::for_match_rule(rule, system, None).await
}

/// Adds the key that's plugged in with `add`, and says each time it wants to be touched.
pub async fn enroll<Adding>(
    pin: String,
    add: fn(String) -> Adding,
    touch: impl Fn(u32),
) -> Result<SignInChange, String>
where
    Adding: Future<Output = zbus::Result<String>>,
{
    let mut touches = touches().await.map_err(|error| explain(&error))?;
    let wanted = async {
        while let Some(message) = touches.next().await {
            if let Ok(step) = message.and_then(|message| message.body().deserialize::<u32>()) {
                touch(step);
            }
        }
        std::future::pending().await
    };
    let added = tokio::time::timeout(WAIT_FOR_TOUCH, add(pin));
    tokio::select! {
        added = added => added.map_or(
            Ok(SignInChange::Refused(SignInRefusal::TimedOut)),
            outcome,
        ),
        never = wanted => never,
    }
}
