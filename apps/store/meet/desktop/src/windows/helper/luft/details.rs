use luft_i18n::t;

use super::found::{self, Luft};
use crate::L10N;
use crate::boot::entries;
use crate::plan::layout::Windows;
use crate::protocol::answers::Installed;
use crate::windows::helper::drive::record::{self, Made};
use crate::windows::helper::drive::state;
use crate::windows::helper::drive::storage::{Layout, MSFT_Partition, Storage};
use crate::windows::helper::drive::windows_drive;
use crate::windows::helper::system::firmware::Nvram;

pub struct Survey {
    pub storage: Storage,
    pub layout: Layout,
    pub windows: Windows,
    pub luft: Luft,
    pub partitions: Vec<MSFT_Partition>,
}

fn survey() -> Result<Option<Survey>, String> {
    let storage = Storage::open()?;
    let Some(luft) = found::find(&storage)? else {
        return Ok(None);
    };
    let drive = windows_drive::find()?;
    let layout = storage.layout(&drive.volume)?;
    let windows = storage.windows_usage(&layout, &drive.volume)?;
    let partitions = storage.all_partitions()?;
    Ok(Some(Survey {
        storage,
        layout,
        windows,
        luft,
        partitions,
    }))
}

pub fn installed() -> Result<Survey, String> {
    survey()?.ok_or_else(|| t!(L10N, "luft-gone"))
}

fn forget_what_is_gone(survey: &Survey) -> Result<(), String> {
    let partitions: Vec<String> = survey
        .partitions
        .iter()
        .filter_map(|partition| partition.guid())
        .collect();
    let boot_entry = Made::read().boot_entry;
    let exists = boot_entry
        .is_some_and(|number| entries::entry(&Nvram, number).is_ok_and(|entry| entry.is_some()));
    record::forget_missing(&partitions, exists)
}

pub fn details() -> Result<Option<Installed>, String> {
    let Some(survey) = survey()? else {
        return Ok(None);
    };
    forget_what_is_gone(&survey)?;
    Ok(Some(survey.describe()))
}

impl Survey {
    pub fn beside_windows(&self) -> bool {
        let end = self.windows.partition.end();
        let start = self.luft.start();
        let between = self
            .layout
            .partitions
            .iter()
            .any(|partition| partition.Offset >= end && partition.Offset < start);
        self.luft.disk.Number == self.layout.disk.Number && start >= end && !between
    }

    pub fn describe(&self) -> Installed {
        Installed {
            drive: self
                .luft
                .disk
                .FriendlyName
                .clone()
                .unwrap_or_default()
                .trim()
                .to_owned(),
            beside_windows: self.beside_windows(),
            size: self.luft.size(),
            windows_size: self.windows.partition.size,
            windows_used: self.windows.used,
            windows_free: self.layout.free_after_windows(),
            leftovers: !state::find(&self.partitions).made.is_empty(),
        }
    }
}
