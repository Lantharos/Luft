use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum SignInWay {
    SecurityKey,
    SmartCard,
    Fingerprint,
    Password,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum TakenOut {
    Lock,
    SignOut,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct SignInPolicy {
    /// The only ways anyone signs in, or all of them when left out.
    pub ways: Option<Vec<SignInWay>>,
    pub password_off: bool,
    /// The AAGUIDs of the only models of security key that may be added.
    pub security_keys: Option<Vec<String>>,
    /// Whether a security key must prove its model with its maker's certificate before it's
    /// added, and only keys that did count.
    pub key_attestation: bool,
    /// The certificates, in PEM, of authorities whose keys prove their model besides the makers
    /// the FIDO Alliance lists, such as the organization's own.
    pub key_attestation_roots: Option<Vec<String>>,
    /// The certificates, in PEM, of the only authorities whose smart cards may be added.
    pub card_issuers: Option<Vec<String>>,
    pub taken_out: Option<TakenOut>,
    /// The only ways administrators confirm it's them, or the ways they sign in with.
    pub administrators: Option<Vec<SignInWay>>,
}

impl Default for SignInPolicy {
    fn default() -> Self {
        Self {
            ways: None,
            password_off: true,
            security_keys: None,
            key_attestation: false,
            key_attestation_roots: None,
            card_issuers: None,
            taken_out: None,
            administrators: None,
        }
    }
}

impl SignInPolicy {
    pub fn allows(&self, way: SignInWay) -> bool {
        self.ways.as_ref().is_none_or(|ways| ways.contains(&way))
    }

    pub fn confirms_with(&self, way: SignInWay) -> bool {
        self.allows(way)
            && self
                .administrators
                .as_ref()
                .is_none_or(|ways| ways.contains(&way))
    }

    pub fn allows_key_model(&self, aaguid: Option<&str>) -> bool {
        self.security_keys.as_ref().is_none_or(|models| {
            aaguid.is_some_and(|aaguid| {
                models
                    .iter()
                    .any(|model| model.eq_ignore_ascii_case(aaguid))
            })
        })
    }
}
