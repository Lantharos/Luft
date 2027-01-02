use adler::{App, Saved, command};

/// What the person chose about how things are shown.
#[adler::data]
#[derive(Clone, Default)]
pub struct Looks {
    /// The other photos of the folder, along the bottom.
    pub strip: bool,
}

pub static LOOKS: Saved<Looks> = Saved::new("looks");

#[command]
pub fn change_looks(app: App, looks: Looks) {
    app.change(&LOOKS, |kept| *kept = looks);
}
