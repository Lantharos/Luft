use adler::{App, Saved, command};

/// What the person chose about how things are shown.
#[adler::data]
#[derive(Clone)]
#[serde(default)]
pub struct Looks {
    /// The other photos of the folder, along the bottom.
    pub strip: bool,
    /// How tall the rows of the library are.
    pub wall: f64,
}

impl Default for Looks {
    fn default() -> Self {
        Self {
            strip: false,
            wall: 190.0,
        }
    }
}

pub static LOOKS: Saved<Looks> = Saved::new("looks");

#[command]
pub fn change_looks(app: App, looks: Looks) {
    app.change(&LOOKS, |kept| *kept = looks);
}
