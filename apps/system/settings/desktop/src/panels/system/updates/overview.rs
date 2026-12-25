use std::sync::{Mutex, MutexGuard};

use luft_software::task::Task;
use serde::Serialize;
use specta::Type;

use super::image;
use super::state;
use super::store::Checked;

#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdatesOverview {
    checked: Option<u64>,
    pub system: image::ImageOverview,
}

#[derive(PartialEq, Eq)]
enum Reload {
    Idle,
    Running,
    Again,
}

static RELOAD: Mutex<Reload> = Mutex::new(Reload::Idle);

fn publish(system: image::ImageOverview, checked: Checked) {
    state::set_overview(UpdatesOverview {
        checked: checked.at,
        system,
    });
}

pub fn load(refresh: Option<Task>) -> Result<(), String> {
    let refreshed = refresh.is_some();
    if !refreshed {
        publish(image::known(image::installed()?), Checked::load());
    }
    if refreshed || image::checked_on_schedule_since() {
        publish(
            image::checked(image::installed()?, refreshed)?,
            Checked::now()?,
        );
    }
    Ok(())
}

fn reloading() -> MutexGuard<'static, Reload> {
    RELOAD
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn reload() {
    {
        let mut reload = reloading();
        if *reload != Reload::Idle {
            *reload = Reload::Again;
            return;
        }
        *reload = Reload::Running;
    }
    std::thread::spawn(|| {
        loop {
            if let Err(error) = load(None) {
                state::fail(error);
            }
            let mut reload = reloading();
            if *reload == Reload::Running {
                *reload = Reload::Idle;
                return;
            }
            *reload = Reload::Running;
        }
    });
}
