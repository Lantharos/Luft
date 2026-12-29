use super::{Updates, image};
use crate::Sender;
use luft_dbus::runtime;
use luft_software::{
    system::image::{ChannelChoice, Deployments, StableRelease},
    variant::{Channel, Variant},
};
use serde_json::json;

#[derive(Default)]
pub(super) struct Options {
    generation: u64,
    pub(super) size: Option<(Variant, u64)>,
}

impl Updates {
    pub(super) fn options(
        &self,
        out: &Sender,
        deployments: Deployments,
        managed: bool,
        hide_graphics: bool,
    ) {
        let channel = deployments.channel_choice();
        let variant = if hide_graphics {
            None
        } else {
            deployments.variant_offer()
        };
        let generation = {
            let mut state = self.0.lock().unwrap();
            state.options.generation += 1;
            state.options.size = None;
            state.options.generation
        };
        out.send("updates.stable", &None::<StableRelease>);
        out.send(
            "updates.variant",
            &variant.map(|to| json!({"to": to, "size": null})),
        );
        if super::super::system::preview() {
            return;
        }
        if !managed
            && matches!(
                channel,
                Some(ChannelChoice {
                    chosen: Channel::Nightly,
                    waiting: false
                })
            )
        {
            let updates = self.clone();
            let out = out.clone();
            runtime::spawn(async move {
                let stable = image::stable_release().await;
                let state = updates.0.lock().unwrap();
                if state.options.generation == generation {
                    out.send("updates.stable", &stable);
                }
            });
        }
        if let Some(to) = variant {
            let updates = self.clone();
            let out = out.clone();
            runtime::handle().spawn_blocking(move || {
                if let Ok(size) = deployments.switch_size(to) {
                    let mut state = updates.0.lock().unwrap();
                    if state.options.generation == generation {
                        state.options.size = Some((to, size));
                        out.send("updates.variant", &json!({"to": to, "size":size}));
                    }
                }
            });
        }
    }
}
