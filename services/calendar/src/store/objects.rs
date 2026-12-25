use serde::{Deserialize, Serialize};

use crate::ics::Component;

/// An occurrence a service already worked out, such as Microsoft's.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Instance {
    pub title: String,
    pub start: i64,
    pub end: i64,
    pub all_day: bool,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub join_url: Option<String>,
    #[serde(default)]
    pub alerts: Vec<i64>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Data {
    Ics { text: String },
    Instance(Instance),
}

/// One thing a calendar holds: an iCalendar file with one event and its
/// moved occurrences, or one occurrence. `href` names it where it came from.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Object {
    pub href: String,
    pub etag: Option<String>,
    pub data: Data,
    #[serde(skip)]
    pub parsed: Option<Component>,
}

impl Object {
    pub fn new(href: String, etag: Option<String>, data: Data) -> Self {
        let mut object = Self {
            href,
            etag,
            data,
            parsed: None,
        };
        object.parse();
        object
    }

    pub fn ics(href: String, etag: Option<String>, calendar: &Component) -> Self {
        Self {
            href,
            etag,
            data: Data::Ics {
                text: calendar.written(),
            },
            parsed: Some(calendar.clone()),
        }
    }

    pub fn parse(&mut self) {
        if let Data::Ics { text } = &self.data {
            self.parsed = Component::parse_all(text)
                .into_iter()
                .find(|component| component.name == "VCALENDAR");
        }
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
/// where it came from, which is good until a time for some services.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Objects {
    pub tag: Option<String>,
    pub until: Option<i64>,
    pub objects: Vec<Object>,
}

impl Objects {
    pub fn holds_the_same(&self, objects: &[Object]) -> bool {
        self.objects.len() == objects.len()
            && self.objects.iter().zip(objects).all(|(one, other)| {
                (&one.href, &one.etag, &one.data) == (&other.href, &other.etag, &other.data)
            })
    }

    pub fn parsed(mut self) -> Self {
        self.objects.iter_mut().for_each(Object::parse);
        self
    }
}
