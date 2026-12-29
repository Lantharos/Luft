use anyhow::{Context, Result, bail, ensure};
use luft_storage::unclaimed::{Marker, WaitingFor};
use serde_json::Value;

use crate::disk::layout::{self, TopLevel};
use crate::disk::{SystemDisk, login};
use crate::drives::{Change, Record};
use crate::errors::Unsupported;
use crate::system::host::command::Tool;

const OTHER_VERSIONS: [&str; 2] = ["staged", "rollback"];

fn require_whole_drives() -> Result<()> {
    let Some(record) = Record::all()
        .into_iter()
        .find(|record| record.change == Some(Change::Decrypt))
    else {
        return Ok(());
    };
    let device = record.device().canonicalize();
    let drive = device.map_or_else(
        |_| "a drive that isn't connected".to_owned(),
        |device| device.display().to_string(),
    );
    bail!(Unsupported(format!(
        "Finish decrypting {drive} in Disks first. Until then, the only key to it is on this computer."
    )))
}

/// Removes the other versions of Luft, whose settings are the ones of whoever had this computer.
fn remove_other_versions() -> Result<()> {
    let status = Tool::new("bootc")
        .args(["status", "--format=json"])
        .output()?;
    let status: Value = serde_json::from_str(&status)?;
    for version in OTHER_VERSIONS {
        if let Some(digest) = status
            .pointer(&format!("/status/{version}/composefs/verity"))
            .and_then(Value::as_str)
        {
            Tool::new("bootc")
                .args(["delete-deployment", digest])
                .unhurried()
                .status()
                .context("Another version of Luft couldn't be removed")?;
        }
    }
    Ok(())
}

/// Has the next start destroy everything people keep on this computer.
pub fn erase() -> Result<()> {
    let _working = layout::claim()?;
    require_whole_drives()?;
    ensure!(
        login::installed(),
        Unsupported("Nobody owns this computer yet, so there's nothing to erase.".to_owned())
    );
    remove_other_versions()?;
    let top = TopLevel::mount(&SystemDisk::find()?.source)?;
    let marker = Marker::at(top.path());
    marker
        .forget_chosen()
        .and_then(|()| marker.wait_for(WaitingFor::Owner))
        .context("The request to erase this computer couldn't be kept")
}
