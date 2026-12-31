use luft_app::{Commands, Empty, Events};
use luft_network::{Failure, Network, Observer, actions, firewall};
use sabine::{AppEvent, SabineWindow};
use serde::Deserialize;
use specta::Type;

const CHANGED: AppEvent<Network> = AppEvent::new("network.changed");
const FAILED: AppEvent<Failure> = AppEvent::new("network.failed");

#[derive(Deserialize, Type)]
struct Toggle {
    enabled: bool,
}

#[derive(Clone)]
struct Page(Events);

impl Observer for Page {
    fn changed(&self, network: Network) {
        self.0.emit(CHANGED, network);
    }

    fn failed(&self, failure: Failure) {
        self.0.emit(FAILED, failure);
    }
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&CHANGED)
        .bridge_event(&FAILED)
        .with_async("network_open", events, |events, Empty {}| {
            luft_network::subscribe(Page(events), true)
        })
        .command("network_close", |Empty {}| {
            luft_network::close();
            Ok(())
        })
        .command_async("network_set_wifi", |Toggle { enabled }| {
            actions::set_wifi(enabled)
        })
        .command_async("network_activate", actions::activate)
        .command_async("network_join", actions::join)
        .command_async("network_firewall", |Empty {}| firewall::read())
}
