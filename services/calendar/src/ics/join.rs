use super::component::Component;

const MEETINGS: [&str; 8] = [
    "https://meet.google.com/",
    "https://teams.microsoft.com/l/meetup-join/",
    "https://teams.live.com/meet/",
    "zoom.us/j/",
    "zoom.us/my/",
    "https://meet.jit.si/",
    ".webex.com/",
    "https://whereby.com/",
];

fn is_meeting(url: &str) -> bool {
    url.starts_with("https://") && MEETINGS.iter().any(|meeting| url.contains(meeting))
}

fn first_meeting(text: &str) -> Option<String> {
    text.split(|character: char| {
        character.is_whitespace() || matches!(character, '<' | '>' | '"' | '(' | ')')
    })
    .map(|word| word.trim_end_matches(['.', ',', ';']))
    .find(|word| is_meeting(word))
    .map(str::to_owned)
}

/// The online meeting a location leads to: a known service's link in it, or any
/// link that's all there is.
pub fn in_location(location: &str) -> Option<String> {
    let whole = location.trim();
    first_meeting(whole).or_else(|| {
        (whole.starts_with("https://") && !whole.contains(char::is_whitespace))
            .then(|| whole.to_owned())
    })
}

/// The address of the online meeting an event is for, from where Google,
/// Microsoft, Zoom and other services put it.
pub fn join_url(event: &Component) -> Option<String> {
    [
        "X-GOOGLE-CONFERENCE",
        "X-MICROSOFT-SKYPETEAMSMEETINGURL",
        "URL",
        "CONFERENCE",
    ]
    .iter()
    .filter_map(|name| event.get(name))
    .map(|property| property.value.trim().to_owned())
    .find(|url| is_meeting(url))
    .or_else(|| in_location(&event.text("LOCATION")?))
    .or_else(|| first_meeting(&event.text("DESCRIPTION")?))
}

#[cfg(test)]
mod tests {
    use super::join_url;
    use crate::ics::component::Component;

    fn event(lines: &str) -> Component {
        Component::parse_all(&format!("BEGIN:VEVENT\n{lines}\nEND:VEVENT\n")).remove(0)
    }

    #[test]
    fn meetings_are_found_where_services_put_them() {
        assert_eq!(
            join_url(&event(
                "X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij"
            ))
            .as_deref(),
            Some("https://meet.google.com/abc-defg-hij")
        );
        assert_eq!(
            join_url(&event(
                "DESCRIPTION:Join: <https://example.zoom.us/j/123?pwd=x>.\\nThanks"
            ))
            .as_deref(),
            Some("https://example.zoom.us/j/123?pwd=x")
        );
        assert_eq!(
            join_url(&event("URL:https://example.com/agenda\nLOCATION:Room 4")),
            None
        );
        assert_eq!(
            join_url(&event("LOCATION:https://meet.example.com/standup")).as_deref(),
            Some("https://meet.example.com/standup")
        );
    }
}
