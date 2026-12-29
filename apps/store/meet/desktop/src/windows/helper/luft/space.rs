use super::details::{Survey, installed};
use crate::protocol::answers::Installed;
use crate::windows::helper::drive::windows_drive;

pub fn extend_windows(survey: &Survey) -> Result<(), String> {
    let layout = survey.storage.layout(&windows_drive::find()?.volume)?;
    let free = layout.free_after_windows();
    if free > 0 {
        survey
            .storage
            .resize(&layout.windows, layout.windows.Size + free)?;
    }
    Ok(())
}

pub fn give_windows() -> Result<Installed, String> {
    extend_windows(&installed()?)?;
    Ok(installed()?.describe())
}
