use luft_calendar::types::{Event, EventDraft, Repeat};

/// What someone changed about an event: only what differs from how it was
/// shown, so everything else stays as it is.
#[derive(Clone, Debug, PartialEq)]
pub struct Change {
    pub title: Option<String>,
    pub location: Option<Option<String>>,
    pub times: bool,
    pub repeat: Option<Repeat>,
    pub reminder: Option<Option<u32>>,
}

fn filled(text: Option<&str>) -> Option<String> {
    text.map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_owned)
}

impl Change {
    pub fn between(shown: &Event, new: &EventDraft) -> Self {
        let title = new.title.trim().to_owned();
        let location = filled(new.location.as_deref());
        Self {
            title: Some(title).filter(|title| *title != shown.title.trim()),
            location: (location != filled(shown.location.as_deref())).then_some(location),
            times: (new.start, new.end, new.all_day) != (shown.start, shown.end, shown.all_day),
            repeat: Some(new.repeat)
                .filter(|repeat| *repeat != shown.repeat && *repeat != Repeat::Custom),
            reminder: (new.reminder != shown.reminder).then_some(new.reminder),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.only_reminder() && self.reminder.is_none()
    }

    /// Whether nothing changes that other people taking part would see.
    pub fn only_reminder(&self) -> bool {
        self.title.is_none() && self.location.is_none() && !self.times && self.repeat.is_none()
    }
}
