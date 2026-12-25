use serde::{Deserialize, Serialize};

use crate::ics::Component;

/// The text of an iCalendar file.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename = "ics")]
pub struct File {
    pub text: String,
}

/// One thing a calendar holds: an iCalendar file with one event and its moved
/// occurrences. `href` names it where it came from.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Object {
    pub href: String,
    pub etag: Option<String>,
    pub data: File,
    #[serde(skip)]
    pub parsed: Option<Component>,
}

impl Object {
    pub fn new(href: String, etag: Option<String>, text: String) -> Self {
        let mut object = Self {
            href,
            etag,
            data: File { text },
            parsed: None,
        };
        object.parse();
        object
    }

    pub fn ics(href: String, etag: Option<String>, calendar: &Component) -> Self {
        Self {
            href,
            etag,
            data: File {
                text: calendar.written(),
            },
            parsed: Some(calendar.clone()),
        }
    }

    pub fn parse(&mut self) {
        self.parsed = Component::parse_all(&self.data.text)
            .into_iter()
            .find(|component| component.name == "VCALENDAR");
    }

    /// The `UID` of the events in it.
    pub fn uid(&self) -> Option<&str> {
        self.parsed
            .as_ref()?
            .events()
            .find_map(|event| event.get("UID"))
            .map(|uid| uid.value.as_str())
    }
}

/// Everything a calendar holds, and the tag that tells whether it changed
/// where it came from.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Objects {
    pub tag: Option<String>,
    pub objects: Vec<Object>,
}

#[derive(Serialize)]
struct Kept<'a> {
    tag: Option<String>,
    objects: Vec<&'a Object>,
}

impl Objects {
    pub fn parsed(mut self) -> Self {
        self.objects.iter_mut().for_each(Object::parse);
        self
    }

    pub fn same_events(&self, other: &Self) -> bool {
        self.objects.len() == other.objects.len()
            && self
                .objects
                .iter()
                .zip(&other.objects)
                .all(|(own, other)| own.href == other.href && own.data.text == other.data.text)
    }

    /// What's written once `new` is in place of the object at `href`, without a
    /// tag because the calendar changes where it came from too.
    pub fn with(&self, href: &str, new: Option<&Object>) -> serde_json::Result<Vec<u8>> {
        serde_json::to_vec(&Kept {
            tag: None,
            objects: self
                .objects
                .iter()
                .filter(|object| object.href != href)
                .chain(new)
                .collect(),
        })
    }
}
