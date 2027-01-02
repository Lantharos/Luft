use std::sync::Arc;

use luft_fido::{Device, Error};
use luft_i18n::t;
use parking_lot::Mutex;
use serde::Serialize;
use specta::Type;
use zeroize::Zeroizing;

use super::lock::SecurityKey;
use super::lock::seeds::{self, Seed};
use crate::l10n::L10N;

const RELYING_PARTY: &str = "com.lantharos.files";
const USER_NAME: &str = "Encrypted files";

const MOST_ENROLLED: usize = 16;

static WAITING: Mutex<Option<Arc<Device>>> = Mutex::new(None);
static ENROLLED: Mutex<Vec<(String, Seed)>> = Mutex::new(Vec::new());

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum KeyProblem {
    NoKey,
    NeedsPin,
    WrongPin,
    PinBlocked,
    PinTooSimple,
    TimedOut,
    Failed,
}

impl KeyProblem {
    /// Whether this says more than `other` about why no key opened a file.
    pub fn outranks(&self, other: &Self) -> bool {
        *other == Self::NoKey && *self != Self::NoKey
    }

    pub fn message(&self) -> String {
        match self {
            Self::NoKey => t!(L10N, "rover-key-none"),
            Self::NeedsPin => t!(L10N, "rover-key-needs-pin"),
            Self::WrongPin => t!(L10N, "rover-key-wrong-pin"),
            Self::PinBlocked => t!(L10N, "rover-key-blocked"),
            Self::PinTooSimple => t!(L10N, "rover-key-pin-too-simple"),
            Self::TimedOut => t!(L10N, "rover-key-timed-out"),
            Self::Failed => t!(L10N, "rover-key-failed"),
        }
    }
}

impl From<Error> for KeyProblem {
    fn from(error: Error) -> Self {
        match error {
            Error::WrongPin => Self::WrongPin,
            Error::PinBlocked => Self::PinBlocked,
            Error::PinTooSimple => Self::PinTooSimple,
            Error::NoCredential => Self::NoKey,
            Error::TimedOut => Self::TimedOut,
            Error::Failed(_) => Self::Failed,
        }
    }
}

/// A security key plugged in that can lock files: one that derives secrets
/// with hmac-secret.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluggedKey {
    name: String,
    has_pin: bool,
    verifies_by_itself: bool,
}

fn capable() -> Option<(Device, String)> {
    luft_fido::plugged().ok()?.into_iter().find_map(|plugged| {
        let device = Device::open(&plugged.path).ok()?;
        device.can_sign_in().then_some((device, plugged.name))
    })
}

/// The security key plugged in now, if it can lock files.
pub fn plugged() -> Option<PluggedKey> {
    capable().map(|(device, name)| PluggedKey {
        name,
        has_pin: device.has_pin(),
        verifies_by_itself: device.verifies_by_itself(),
    })
}

/// Makes a credential on the plugged key, choosing `pin` for it first when it
/// has none, and derives the seed a file is locked to. Takes two touches.
pub fn enroll(pin: Option<&str>, touched: impl Fn(u8)) -> Result<SecurityKey, KeyProblem> {
    let (device, name) = capable().ok_or(KeyProblem::NoKey)?;
    let pin = match pin {
        Some(pin) if !device.has_pin() => {
            device.set_pin(pin)?;
            Some(pin)
        }
        Some(pin) => Some(pin),
        None if device.has_pin() && !device.verifies_by_itself() => {
            return Err(KeyProblem::NeedsPin);
        }
        None => None,
    };
    let device = waiting(device);
    let made = (|| {
        touched(1);
        let made = device.make_credential(
            RELYING_PARTY,
            &seeds::random::<16>(),
            USER_NAME,
            &seeds::random(),
            pin,
            false,
        )?;
        let salt = seeds::random();
        touched(2);
        let secret = device.hmac_secret(RELYING_PARTY, &made.credential.id, &salt, pin)?;
        let seed: Seed = seeds::from_key_secret(&secret, &salt);
        let key = SecurityKey::new(&made.credential.id, &salt, pin.is_some(), name, &seed);
        let mut enrolled = ENROLLED.lock();
        if enrolled.len() == MOST_ENROLLED {
            enrolled.remove(0);
        }
        enrolled.push((key.credential.clone(), seed));
        Ok::<_, Error>(key)
    })();
    WAITING.lock().take();
    Ok(made?)
}

/// The seed of a key added a moment ago, which a new lock seals its lock key
/// to. It's handed out once.
pub fn enrolled(key: &SecurityKey) -> Option<Seed> {
    let mut enrolled = ENROLLED.lock();
    let index = enrolled
        .iter()
        .position(|(credential, _)| *credential == key.credential)?;
    Some(enrolled.remove(index).1)
}

/// The secret `credential` derives from `salt`, from whichever plugged key
/// holds it.
pub fn secret(
    credential: &[u8],
    salt: &[u8; 32],
    pin: Option<&str>,
) -> Result<Zeroizing<[u8; 32]>, KeyProblem> {
    let plugged = luft_fido::plugged().map_err(KeyProblem::from)?;
    let device = plugged
        .iter()
        .filter_map(|plugged| Device::open(&plugged.path).ok())
        .find(|device| device.holds(RELYING_PARTY, credential).unwrap_or(false))
        .ok_or(KeyProblem::NoKey)?;
    let device = waiting(device);
    let secret = device.hmac_secret(RELYING_PARTY, credential, salt, pin);
    WAITING.lock().take();
    Ok(secret?)
}

fn waiting(device: Device) -> Arc<Device> {
    let device = Arc::new(device);
    *WAITING.lock() = Some(device.clone());
    device
}

/// Stops waiting for a touch.
pub fn cancel() {
    if let Some(device) = WAITING.lock().as_ref() {
        device.cancel();
    }
}
