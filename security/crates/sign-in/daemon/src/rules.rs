use luft_policy::{Policy, SignInPolicy, SignInWay};

use crate::card;
use crate::fido::attestation::Trust;
use crate::store::{Person, SecurityKey, SmartCard};
use crate::ways::{self, Ways};

/// What the organization's policy lets count, for signing in or for confirming it's an
/// administrator.
pub struct Rules {
    policy: SignInPolicy,
    confirming: bool,
    trust: Option<Trust>,
}

/// Whether one of someone's security keys counts, and if not, whether adding it again would
/// make it count.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Standing {
    Counts,
    AddAgain,
    Refused,
}

impl Standing {
    pub fn name(self) -> &'static str {
        match self {
            Self::Counts => "counts",
            Self::AddAgain => "add-again",
            Self::Refused => "refused",
        }
    }
}

impl Rules {
    fn of(policy: SignInPolicy, confirming: bool) -> Self {
        Self {
            trust: Trust::of(&policy),
            policy,
            confirming,
        }
    }

    pub fn signing_in() -> Self {
        Self::of(Policy::load().sign_in, false)
    }

    pub fn confirming() -> Self {
        Self::of(Policy::load().sign_in, true)
    }

    /// Who may vouch for the model of a key being added, when the organization asks keys to
    /// prove it.
    pub fn trust(&self) -> Option<&Trust> {
        self.trust.as_ref()
    }

    pub fn allows_key_model(&self, model: Option<&str>) -> bool {
        self.policy.allows_key_model(model)
    }

    pub fn allows(&self, way: SignInWay) -> bool {
        if self.confirming {
            self.policy.confirms_with(way)
        } else {
            self.policy.allows(way)
        }
    }

    pub fn admits_key(&self, key: &SecurityKey) -> bool {
        self.standing(key) == Standing::Counts
    }

    pub fn standing(&self, key: &SecurityKey) -> Standing {
        if !self.allows(SignInWay::SecurityKey) || !self.allows_key_model(key.model.as_deref()) {
            return Standing::Refused;
        }
        match &self.trust {
            Some(_) if key.attestation.is_none() => Standing::AddAgain,
            Some(trust) if !trust.still_trusts(key) => Standing::Refused,
            _ => Standing::Counts,
        }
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
        self.policy.password_off && !crate::ways::private_homes()
    }

    /// The keys and cards of `person` that count, and whether the password counts beside
    /// them: it does while they chose it or the policy keeps it on, and only while the policy
    /// allows it at all.
    pub fn usable(&self, person: &Person) -> Person {
        Person {
            unlocks_storage: person.unlocks_storage.clone(),
            password: (person.password || !self.password_can_go_off())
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

    pub fn can_use_fingerprint(&self, uid: u32, user: &str, locked: bool) -> bool {
        self.allows(SignInWay::Fingerprint)
            && (!locked || ways::prepared(uid))
            && ways::has_fingerprints(user)
            && (!self.allows(SignInWay::Password) || ways::recent_password(uid))
    }

    pub fn login(&self, person: &Person, locked: bool) -> Person {
        let mut usable = self.usable(person);
        if locked {
            usable
                .keys
                .retain(|key| person.unlocks_storage.contains(&key.id));
            usable
                .cards
                .retain(|card| person.unlocks_storage.contains(&card.id));
            usable.password = self.allows(SignInWay::Password);
        }
        usable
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
            model: model.map(str::to_owned),
            ..crate::store::tests::key("k")
        }
    }

    fn rules(policy: SignInPolicy, confirming: bool) -> Rules {
        Rules::of(policy, confirming)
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
    fn keys_added_before_the_organization_asked_for_proof_must_be_added_again() {
        let policy = SignInPolicy {
            key_attestation: true,
            ..SignInPolicy::default()
        };
        let mut person = Person {
            keys: vec![key(None)],
            ..Person::default()
        };
        assert_eq!(
            rules(policy.clone(), false).standing(&person.keys[0]),
            Standing::AddAgain
        );
        assert!(rules(policy.clone(), false).usable(&person).keys.is_empty());
        person.keys[0].attestation = Some("proved".into());
        assert_eq!(
            rules(policy, false).standing(&person.keys[0]),
            Standing::Counts
        );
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
