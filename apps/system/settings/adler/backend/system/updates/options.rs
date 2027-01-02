use adler::{App, Topic, Type};
use luft_policy::SystemUpdatesPolicy;
use luft_software::system::image::{self, ChannelChoice, Deployments, StableRelease};
use luft_software::variant::{Channel, Variant};
use serde::Serialize;

use super::super::super::preview;
use super::state::Updates;

/// Whether a stable version is out to move to.
pub static STABLE: Topic<Option<StableRelease>> = Topic::new("stable-release");
/// The graphics drivers that suit this computer better than its own.
pub static GRAPHICS: Topic<Option<GraphicsOffer>> = Topic::new("graphics-offer");

#[derive(Serialize, Type)]
pub struct GraphicsOffer {
    to: Variant,
    size: Option<u64>,
}

/// Finds out what else this computer could run.
pub async fn look(app: App, deployments: Deployments, rules: SystemUpdatesPolicy) {
    let updates = app.state::<Updates>();
    let status = deployments.status();
    let suited = deployments.variant_offer().filter(|_| {
        rules.image.is_none() && status.returning.is_none() && status.switching.is_none()
    });
    let on_nightly = deployments.channel_choice().is_some_and(|choice| {
        let ChannelChoice { chosen, waiting } = choice;
        chosen == Channel::Nightly && !waiting
    });
    updates.switch.take();
    app.send(&STABLE, &None);
    app.send(
        &GRAPHICS,
        &suited.map(|to| GraphicsOffer { to, size: None }),
    );
    if preview() {
        return;
    }
    tokio::join!(
        async {
            if on_nightly && rules.channel.is_none() && rules.image.is_none() {
                app.send(&STABLE, &Some(image::stable_release().await));
            }
        },
        async {
            let Some(to) = suited else {
                return;
            };
            let size = adler::blocking(move || deployments.switch_size(to)).await;
            if let Ok(size) = size {
                updates.switch.set(Some((to, size)));
                app.send(
                    &GRAPHICS,
                    &Some(GraphicsOffer {
                        to,
                        size: Some(size),
                    }),
                );
            }
        },
    );
}
