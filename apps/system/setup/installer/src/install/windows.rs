use std::path::Path;

use anyhow::Result;
use luft_installer_contract::{Drive, DriveBlock, WindowsBlock, WindowsChoices};
use luft_windows::bluetooth::{Pairing, bluez};
use luft_windows::change::{self, Change};

use super::configure::deployment::Deployment;
use super::drive::plan::Plan;
use crate::survey::Survey;

pub struct Windows {
    device: String,
    changes: Vec<Change>,
    pairings: Vec<Pairing>,
}

impl Windows {
    /// Every Windows that stays on the computer and can be changed, on any drive.
    pub fn staying(survey: &Survey, plan: &Plan, choices: WindowsChoices) -> Vec<Self> {
        survey
            .found
            .drives
            .iter()
            .filter(|drive| !(plan.wipe && drive.block == plan.drive))
            .filter(|drive| drive.blocked != Some(DriveBlock::ReadOnly))
            .filter_map(|drive| Self::on(survey, drive, choices))
            .collect()
    }

    fn on(survey: &Survey, drive: &Drive, choices: WindowsChoices) -> Option<Self> {
        let windows = drive.windows.as_ref().filter(|windows| {
            !matches!(
                windows.blocked,
                Some(WindowsBlock::Bitlocker | WindowsBlock::Hibernated | WindowsBlock::Dirty)
            )
        })?;
        let details = survey.windows.get(&drive.block)?;
        let changes = [
            (
                choices.fast_startup_off && windows.fast_startup,
                Change::FastStartupOff,
            ),
            (
                choices.universal_clock && !windows.universal_clock,
                Change::UniversalClock,
            ),
        ]
        .into_iter()
        .filter_map(|(wanted, change)| wanted.then_some(change))
        .collect();
        let pairings = if choices.bluetooth {
            details.bluetooth.clone()
        } else {
            Vec::new()
        };
        Some(Self {
            device: details.device.clone(),
            changes,
            pairings,
        })
    }

    pub fn change(&self) {
        if self.changes.is_empty() {
            return;
        }
        if let Err(error) = change::apply(Path::new(&self.device), &self.changes) {
            eprintln!("Windows' settings weren't changed: {error:#}");
        }
    }

    pub fn bring_bluetooth(&self, deployment: &Deployment) -> Result<()> {
        if self.pairings.is_empty() {
            return Ok(());
        }
        let storage = deployment.var(bluez::STORAGE.trim_start_matches("/var/"));
        bluez::import(&storage, &self.pairings)?;
        deployment.relabel(&[storage])
    }
}
