use std::cell::RefCell;

use adler::{App, State, Topic, command};
use gio::File;

use crate::apps::rover::backend::folder::entry::Entry;
use crate::apps::rover::backend::folder::live::{Host, Live, News};

/// The files used last, kept up to date while they're followed.
pub static RECENTS: Topic<[Entry]> = Topic::new("recents");

/// As many as a wide window has room for.
const SHOWN: usize = 12;

struct Recent(App);

impl Host for Recent {
    fn tell(&self, _: &File, news: News) {
        if let News::Listed(listing) = news {
            let recent: Vec<_> = listing
                .iter()
                .flat_map(|listing| listing.entries())
                .take(SHOWN)
                .cloned()
                .collect();
            self.0.send(&RECENTS, &recent);
        }
    }

    fn keeps(&self, entry: &Entry) -> bool {
        !entry.directory && !entry.hidden && !entry.locked
    }
}

/// The files used last, for as long as a home page shows them.
#[derive(Default)]
pub struct Recents(RefCell<Option<Live>>);

#[command]
pub fn follow_recents(app: App, recents: State<Recents>, on: bool) {
    recents
        .0
        .replace(on.then(|| Live::open(File::for_uri("recent:///"), Recent(app))));
}
