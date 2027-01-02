mod firmware;
mod options;
mod state;
mod work;

use std::pin::pin;

use adler::{App, Builder, State, command, commands, topics};
use futures_util::StreamExt;
use luft_policy::Policy;
use luft_software::system::image::{self, Deployments, StableRelease, UpdatePolicy};
use luft_software::variant::{Channel, Variant};
use settings_lib::UpdateOffer;

use super::super::{outside, preview, unless_managed};
use state::{FIRMWARE, SYSTEM, Updates};
use work::{PROBLEM, PROGRESS, UpdateWork, WORK};

/// Says what the system could be updated to. The page about updates also shows the
/// `options` there are, and every page but the first firmware.
pub async fn follow(app: &App, options: bool, firmware: bool) {
    let updates = app.state::<Updates>();
    updates.refresh(options).await;
    if preview() {
        return;
    }
    if !updates.following.replace(true) {
        adler::spawn(follow_downloads(updates.clone()));
    }
    tokio::join!(
        async {
            if firmware {
                updates.find_firmware().await;
            }
        },
        async {
            if updates.looked_on_schedule().await && state::look().await.is_ok() {
                updates.refresh(false).await;
            }
        },
    );
}

/// Shows downloads that start on schedule or from elsewhere, for as long as Settings is open.
async fn follow_downloads(updates: State<Updates>) {
    let Ok(changes) = image::changes().await else {
        return;
    };
    let mut changes = pin!(changes);
    loop {
        if updates.idle() {
            adler::spawn(follow_download(updates.clone()));
        }
        tokio::select! {
            change = changes.next() => if change.is_none() {
                return;
            },
            () = updates.finished.notified() => {}
        }
    }
}

async fn follow_download(updates: State<Updates>) {
    if image::downloading().await.unwrap_or(false) {
        let size = updates.offered_size();
        updates
            .work(UpdateWork::Download, async |task| {
                image::follow(size, task).await
            })
            .await;
    }
}

#[command]
async fn check_for_updates(updates: State<Updates>) {
    updates
        .work(UpdateWork::Check, async |_| state::look().await)
        .await;
}

#[command]
async fn download_update(updates: State<Updates>) {
    if let Some(size) = updates.offered_size() {
        updates
            .work(UpdateWork::Download, async |task| {
                image::download(Some(size), task).await
            })
            .await;
    }
}

/// Goes back to the version before with the next restart, or stays on this one after all.
#[command]
async fn roll_back(updates: State<Updates>) {
    updates
        .work(UpdateWork::Rollback, async |_| image::rollback().await)
        .await;
}

/// Gets updates from another channel, or no longer waits for the one that was chosen.
#[command]
async fn use_channel(updates: State<Updates>, channel: Channel, waiting: bool) {
    updates
        .work(UpdateWork::Channel { to: channel }, async |task| {
            let rules = Policy::load().updates;
            unless_managed(rules.channel.is_some() || rules.image.is_some())?;
            let choice = Deployments::load().await?.channel_choice();
            if choice.is_none_or(|choice| choice.waiting != waiting || choice.chosen == channel) {
                return Ok(());
            }
            if !waiting
                && channel == Channel::Stable
                && image::stable_release().await != StableRelease::Released
            {
                return Ok(());
            }
            image::switch_channel(channel, task).await?;
            UpdateOffer::default().save()
        })
        .await;
}

/// Gets the version of the system with other graphics drivers.
#[command]
async fn use_graphics(updates: State<Updates>, variant: Variant) {
    let size = updates.switch_size(variant);
    updates
        .work(UpdateWork::Switch { to: variant }, async |task| {
            unless_managed(Policy::load().updates.image.is_some())?;
            let deployments = Deployments::load().await?;
            let status = deployments.status();
            if deployments.variant_offer() != Some(variant)
                || status.returning.is_some()
                || status.switching.is_some()
            {
                return Ok(());
            }
            image::switch(variant, size, task).await?;
            UpdateOffer::default().save()
        })
        .await;
}

#[command]
async fn install_firmware(updates: State<Updates>, id: String, version: String) {
    updates
        .work(UpdateWork::Firmware, async |task| {
            firmware::install(&id, &version, task).await
        })
        .await;
}

/// Stops a download that isn’t being installed yet.
#[command]
fn stop_update(updates: State<Updates>) {
    updates.stop();
}

/// Chooses how often the system looks for updates, and whether it downloads them.
#[command]
async fn set_update_policy(updates: State<Updates>, policy: UpdatePolicy) -> Result<(), String> {
    image::set_policy(policy).await?;
    updates.refresh(false).await;
    Ok(())
}

pub fn updates(app: Builder) -> Builder {
    app.commands(outside(commands![
        check_for_updates,
        download_update,
        roll_back,
        use_channel,
        use_graphics,
        install_firmware,
        stop_update,
        set_update_policy,
    ]))
    .topics(topics![
        SYSTEM,
        FIRMWARE,
        WORK,
        PROGRESS,
        PROBLEM,
        options::STABLE,
        options::GRAPHICS,
    ])
    .setup(|app| {
        app.manage(Updates::new(app.clone()));
        Ok(())
    })
}
