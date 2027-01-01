use std::sync::Arc;

use serde::Serialize;

use crate::layout::{self, LayoutEntry};
use crate::method::{self, Summary};

/// Everything that was made with Keyboards, by name.
#[derive(Serialize, Default, PartialEq)]
pub struct Library {
    layouts: Vec<LayoutEntry>,
    methods: Vec<Summary>,
}

/// Where the library is kept, which one thing changes at a time.
pub struct Shelf {
    listener: Arc<dyn Fn(&Library) + Send + Sync>,
    told: Option<Library>,
}

impl Shelf {
    pub fn new(listener: Arc<dyn Fn(&Library) + Send + Sync>) -> Self {
        Self {
            listener,
            told: None,
        }
    }

    pub fn refresh(&mut self) {
        let library = Library {
            layouts: layout::list(),
            methods: method::list(),
        };
        if self.told.as_ref() != Some(&library) {
            (self.listener)(&library);
            self.told = Some(library);
        }
    }
}
