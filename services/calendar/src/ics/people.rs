use super::component::Component;
use super::lines::Property;

/// The addresses a property such as `ORGANIZER` gives someone, in lower case:
/// its value, and the e-mail address iCloud keeps beside it.
fn addresses(property: &Property) -> Vec<String> {
    let mut addresses = vec![property.value.trim().to_lowercase()];
    addresses.extend(
        property
            .param("EMAIL")
            .map(|email| format!("mailto:{}", email.to_lowercase())),
    );
    addresses
}

fn is_mine(property: &Property, mine: &[String]) -> bool {
    addresses(property)
        .iter()
        .any(|address| mine.contains(address))
}

/// Whether someone else's event invites one of `mine`, a person's own
/// addresses in lower case.
pub fn invited(event: &Component, mine: &[String]) -> bool {
    event
        .get("ORGANIZER")
        .is_some_and(|organizer| !is_mine(organizer, mine))
        && event
            .all("ATTENDEE")
            .any(|attendee| is_mine(attendee, mine))
}

/// Whether anyone else takes part, whom a server would write to when the event
/// is added or removed.
pub fn has_guests(event: &Component, mine: &[String]) -> bool {
    event
        .all("ATTENDEE")
        .any(|attendee| !is_mine(attendee, mine))
}
