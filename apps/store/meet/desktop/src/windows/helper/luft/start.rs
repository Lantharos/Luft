use luft_i18n::t;

use super::details::{Survey, installed};
use super::esp;
use crate::L10N;
use crate::boot::entries;
use crate::boot::load_option;
use crate::windows::helper::system::firmware::{self, Nvram};

const LOADER: &str = r"\EFI\luft\shimx64.efi";
const LABEL: &str = "Luft";

fn start_entry(survey: &Survey) -> Result<u16, String> {
    let listed = entries::listed(&Nvram)?;
    let existing = listed.iter().find_map(|(number, option)| {
        let decoded = load_option::decode(option)?;
        decoded
            .file
            .is_some_and(|file| file.eq_ignore_ascii_case(LOADER))
            .then_some(*number)
    });
    if let Some(number) = existing {
        return Ok(number);
    }
    let holding =
        esp::holding_luft(&survey.partitions).ok_or_else(|| t!(L10N, "luft-no-start-entry"))?;
    let disk = survey.storage.disk(holding.DiskNumber)?;
    let guid = holding
        .guid()
        .ok_or_else(|| t!(L10N, "drive-guid-unreadable"))?;
    let partition =
        firmware::partition_on_disk(disk.Number, u64::from(disk.LogicalSectorSize), &guid)?;
    entries::add(&Nvram, &partition, LOADER, LABEL)
}

pub fn start() -> Result<(), String> {
    let survey = installed()?;
    let number = start_entry(&survey)?;
    entries::boot_next(&Nvram, number)?;
    firmware::restart()
}
