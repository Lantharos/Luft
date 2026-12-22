use crate::card::{self, Found};
use crate::fido::{self, Device};
use crate::rules::Rules;
use crate::store::{Person, Store};

fn holds_a_key(person: &Person, devices: &[Device]) -> bool {
    person.keys.iter().any(|key| {
        devices.iter().any(|device| {
            device
                .holds(fido::RELYING_PARTY, &key.credential)
                .unwrap_or(false)
        })
    })
}

fn has_a_card_in(person: &Person, inserted: &[Found]) -> bool {
    person.cards.iter().any(|card| {
        inserted
            .iter()
            .any(|found| found.certificate == card.certificate)
    })
}

/// The accounts whose enrolled security key is plugged in or whose enrolled smart card is in
/// a reader now, among the ones the policy lets them sign in with. Keys are asked without a
/// touch.
pub fn accounts() -> Vec<u32> {
    let rules = Rules::signing_in();
    let people: Vec<(u32, Person)> = Store::system()
        .people()
        .map(|(uid, person)| (uid, rules.login(&person, crate::ways::locked(uid))))
        .filter(|(_, person)| !person.keys.is_empty() || !person.cards.is_empty())
        .collect();
    if people.is_empty() {
        return Vec::new();
    }
    let devices: Vec<Device> = fido::plugged()
        .unwrap_or_default()
        .iter()
        .filter_map(|plugged| Device::open(&plugged.path).ok())
        .collect();
    let inserted = if people.iter().any(|(_, person)| !person.cards.is_empty()) {
        card::inserted().unwrap_or_default()
    } else {
        Vec::new()
    };
    people
        .into_iter()
        .filter(|(_, person)| holds_a_key(person, &devices) || has_a_card_in(person, &inserted))
        .map(|(uid, _)| uid)
        .collect()
}
