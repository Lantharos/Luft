use luft_policy::{Policy, SignInPolicy, SignInWay};

use crate::card;
use crate::store::{Person, SecurityKey, SmartCard};
use crate::ways::Ways;

/// What the organization's policy lets count, for signing in or for confirming it's an
/// administrator.
pub struct Rules {
    policy: SignInPolicy,
    confirming: bool,
}

impl Rules {
    pub fn signing_in() -> Self {
        Self {
            policy: Policy::load().sign_in,
            confirming: false,
        }
    }

    pub fn confirming() -> Self {
        Self {
            policy: Policy::load().sign_in,
            confirming: true,
        }
    }

    pub fn allows(&self, way: SignInWay) -> bool {
        if self.confirming {
            self.policy.confirms_with(way)
        } else {
            self.policy.allows(way)
        }
    }

    pub fn admits_key(&self, key: &SecurityKey) -> bool {
        self.allows(SignInWay::SecurityKey) && self.policy.allows_key_model(key.model.as_deref())
    }

    pub fn admits_card(&self, certificate: &[u8]) -> bool {
        self.allows(SignInWay::SmartCard)
            && self.policy.card_issuers.as_ref().is_none_or(|issuers| {
                issuers
                    .iter()
                    .any(|issuer| card::issued_by(certificate, issuer))
            })
    }

    pub fn password_can_go_off(&self) -> bool {
        self.policy.password_off
    }

    /// The keys and cards of `person` that count, and whether the password counts beside
    /// them: it does while they chose it or the policy keeps it on, and only while the policy
    /// allows it at all.
    pub fn usable(&self, person: &Person) -> Person {
        Person {
            password: (person.password || !self.policy.password_off)
                && self.allows(SignInWay::Password),
            keys: person
                .keys
                .iter()
                .filter(|key| self.admits_key(key))
                .cloned()
                .collect(),
            cards: person
                .cards
                .iter()
                .filter(|card: &&SmartCard| self.admits_card(&card.certificate))
                .cloned()
                .collect(),
        }
    }

    pub fn ways(&self, person: &Person, fingerprint: bool) -> Ways {
        Ways::of(
            &self.usable(person),
            fingerprint && self.allows(SignInWay::Fingerprint),
        )
    }
}

#[cfg(test)]
mod tests {
    use luft_policy::SignInPolicy;

    use super::*;
    use crate::ways::{FINGERPRINT, PASSWORD, SECURITY_KEY};

    fn key(model: Option<&str>) -> SecurityKey {
        SecurityKey {
            id: "k".into(),
            name: "Key".into(),
            credential: Vec::new(),
            public_key: Vec::new(),
            eddsa: false,
            salt: Vec::new(),
            device: None,
            lock_on_removal: false,
            model: model.map(str::to_owned),
        }
    }

    fn rules(policy: SignInPolicy, confirming: bool) -> Rules {
        Rules { policy, confirming }
    }

    #[test]
    fn a_password_left_out_still_signs_in_until_another_way_is_there() {
        let policy = SignInPolicy {
            ways: Some(vec![SignInWay::SecurityKey]),
            ..SignInPolicy::default()
        };
        let mut person = Person::default();
        assert_eq!(
            rules(policy.clone(), false).ways(&person, true).names(),
            [PASSWORD]
        );
        person.keys.push(key(None));
        assert_eq!(
            rules(policy, false).ways(&person, true).names(),
            [SECURITY_KEY]
        );
    }

    #[test]
    fn only_the_listed_models_of_key_count() {
        let policy = SignInPolicy {
            security_keys: Some(vec!["CB69481E-8FF7-4039-93EC-0A2729A154A8".into()]),
            ..SignInPolicy::default()
        };
        let person = Person {
            keys: vec![
                key(Some("cb69481e-8ff7-4039-93ec-0a2729a154a8")),
                key(Some("ee882879-721c-4913-9775-3dfcce97072a")),
                key(None),
            ],
            ..Person::default()
        };
        assert_eq!(rules(policy, false).usable(&person).keys.len(), 1);
    }

    #[test]
    fn administrators_confirm_only_the_ways_listed_for_them() {
        let policy = SignInPolicy {
            password_off: false,
            administrators: Some(vec![SignInWay::SecurityKey, SignInWay::SmartCard]),
            ..SignInPolicy::default()
        };
        let person = Person {
            password: false,
            keys: vec![key(None)],
            ..Person::default()
        };
        assert_eq!(
            rules(policy.clone(), false).ways(&person, true).names(),
            [SECURITY_KEY, FINGERPRINT, PASSWORD]
        );
        assert_eq!(
            rules(policy, true).ways(&person, true).names(),
            [SECURITY_KEY]
        );
    }
}
