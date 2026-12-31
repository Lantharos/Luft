use gio::File;

use super::Sender;
use super::folder::{Entry, Host, Live, News};

/// As many as a wide window has room for.
const SHOWN: usize = 12;

struct Recents(Sender);

impl Host for Recents {
    fn tell(&self, _: &File, news: News) {
        if let News::Listed(listing) = news {
            let recent: Vec<_> = listing
                .iter()
                .flat_map(|listing| listing.entries())
                .take(SHOWN)
                .collect();
            self.0.send("rover.recents", &recent);
        }
    }

    fn keeps(&self, entry: &Entry) -> bool {
        !entry.directory && !entry.hidden && !entry.locked
    }
}

/// Sends the files used last, and again whenever they change, for as long as
/// a home page shows them.
pub(super) fn worker(out: Sender) -> impl FnMut(&str) {
    let mut recent = None;
    move |json| {
        drop(recent.take());
        if json == "true" {
            recent = Some(Live::open(
                File::for_uri("recent:///"),
                Recents(out.clone()),
            ));
        }
    }
}
