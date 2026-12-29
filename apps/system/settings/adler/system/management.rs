use crate::Sender;
use luft_app::Empty;
use luft_dbus::runtime::spawn;
use luft_policy::Policy;
use serde_json::json;
use settings_lib::{erase, joining};
use tokio::sync::watch;

pub(super) async fn publish(out: &Sender) {
    let (member, available) = tokio::join!(joining::current(), erase::erasable(Empty {}));
    out.send(
        "settings.management",
        &json!({ "policy": Policy::load(), "member": member.ok(), "erasable": available.unwrap_or(false) }),
    );
}

impl super::Maintenance {
    pub(in super::super) fn sticks(&mut self, out: &Sender, json: &str) {
        self.enrollment = None;
        out.send("settings.stick", &serde_json::Value::Null);
        if super::super::system::preview() || json != "true" {
            return;
        }
        let (stop, cancel) = watch::channel(());
        self.enrollment = Some(cancel);
        let out = out.clone();
        spawn(async move {
            let emit = |found| {
                if !stop.is_closed() {
                    out.send("settings.stick", &found);
                }
            };
            let initial = async {
                if let Ok(found) = joining::on_sticks().await {
                    emit(found);
                }
            };
            tokio::join!(joining::watch(emit, stop.closed()), initial);
        });
    }
}
