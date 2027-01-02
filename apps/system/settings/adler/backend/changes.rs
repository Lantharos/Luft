use std::rc::Rc;

use gio::prelude::*;
use tokio::sync::Notify;

/// Notices changes to GSettings, as one when many come at once.
#[derive(Default)]
pub struct Changes(Rc<Notify>);

impl Changes {
    pub fn follow(&self, settings: &gio::Settings) {
        let changed = self.0.clone();
        settings.connect_changed(None, move |_, _| changed.notify_one());
    }

    pub fn follow_key(&self, settings: &gio::Settings, key: &str) {
        let changed = self.0.clone();
        settings.connect_changed(Some(key), move |_, _| changed.notify_one());
    }

    pub async fn next(&self) {
        self.0.notified().await;
    }
}
