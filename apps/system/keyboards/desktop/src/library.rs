use serde::{Deserialize, Serialize};
use specta::Type;

use crate::layout::{self, LayoutEntry};
use crate::method::{self, MethodEntry};

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Layout,
    Method,
}

/// Something that was made with Keyboards.
#[derive(Serialize, Deserialize, Clone, Type)]
pub struct Made {
    pub kind: Kind,
    pub id: String,
}

impl Made {
    pub(crate) fn layout(id: impl Into<String>) -> Self {
        Self {
            kind: Kind::Layout,
            id: id.into(),
        }
    }

    pub(crate) fn method(id: impl Into<String>) -> Self {
        Self {
            kind: Kind::Method,
            id: id.into(),
        }
    }

    pub fn delete(&self) -> Result<(), String> {
        match self.kind {
            Kind::Layout => layout::remove(&self.id),
            Kind::Method => method::remove(&self.id),
        }
    }
}

/// Everything that was made with Keyboards, by name.
#[derive(Serialize, PartialEq, Type)]
pub struct Library {
    layouts: Vec<LayoutEntry>,
    methods: Vec<MethodEntry>,
}

impl Library {
    pub fn read() -> Self {
        Self {
            layouts: layout::list(),
            methods: method::list(),
        }
    }
}
