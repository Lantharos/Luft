use std::fs;
use std::path::Path;

use anyhow::{Context, Result};
use luft_storage::unclaimed::{self, CHOSEN, Marker, RUNNING};
use rustix::mount::{MountFlags, mount};

use super::{machine, remove};
use crate::disk::layout::TopLevel;
use crate::disk::login::{self, boot};
use crate::disk::moving::copy::{self, Progress};
use crate::disk::splash::show;
use crate::paths;
use crate::system::host::blocks;
use crate::system::host::command::Tool;

const RENEWED: [&str; 2] = ["etc", "var"];
const RULES: &str = "/run/tmpfiles.d";

fn copy_whole(from: &Path, to: &Path) -> Result<()> {
    Tool::new("cp")
        .args(["--archive", "--no-target-directory"])
        .args([from, to])
        .unhurried()
        .status()
}

fn renew_from(image: &Path) -> Result<()> {
    for name in RENEWED {
        let folder = Path::new(boot::SYSTEM).join(name);
        copy::removal::empty(&folder, &Progress::default())
            .and_then(|()| copy_whole(&image.join(name), &folder))
            .with_context(|| format!("Could not renew /{name}"))?;
    }
    Ok(())
}

fn restore_chosen(kept: &Path) -> Result<()> {
    for name in CHOSEN {
        let from = kept.join(name);
        if from.symlink_metadata().is_err() {
            continue;
        }
        boot::folder(
            Path::new(name)
                .parent()
                .context("Settings are in folders")?,
        )?;
        unclaimed::copy(&from, &Path::new(boot::SYSTEM).join(name))?;
    }
    Ok(())
}

fn keep_in_memory() -> Result<()> {
    let mut rules = String::new();
    for (folder, rule) in login::in_memory() {
        mount(
            "tmpfs",
            &boot::folder(Path::new(folder.trim_start_matches('/')))?,
            "tmpfs",
            MountFlags::NOSUID | MountFlags::NODEV,
            c"mode=0700,size=25%",
        )
        .with_context(|| format!("Could not keep {folder} in memory"))?;
        rules += &rule;
    }
    fs::create_dir_all(RULES)?;
    fs::write(Path::new(RULES).join("luft-unclaimed.conf"), rules)?;
    boot::keep_memory_off_the_drive()
}

/// Starts a computer nobody owns as if it had just been installed, each time until someone sets
/// it up. A start that was interrupted, or a takeover that was, leaves nothing the next one keeps.
pub fn renew() -> Result<()> {
    let marker = Marker::at(Path::new(boot::ROOT));
    let Some(waiting_for) = marker.waiting_for()? else {
        return Ok(());
    };
    let root = blocks::mount_at(boot::ROOT).context("Missing system volume")?;
    let partition = login::adjacent(&root.source)?;
    let erasing = machine::in_use(&partition)?;
    if erasing {
        show(&["show", "erasing"]);
        machine::destroy(&partition)?;
    }
    let top = TopLevel::mount_from(&root.source, false)?;
    remove(&top.path().join(login::ACCOUNTS))?;
    boot::with_image(renew_from)?;
    boot::distrust_public()?;
    restore_chosen(&Marker::at(top.path()).chosen())?;
    if erasing {
        if let Err(error) = copy::give_back(top.path()) {
            eprintln!("The drive wasn't told about the space that's free now: {error:#}");
        }
        show(&["show", "boot-up"]);
    }
    keep_in_memory()?;
    paths::ensure_private(paths::RUNTIME)?;
    fs::write(RUNNING, waiting_for.name())?;
    eprintln!("This computer waits for its {}", waiting_for.name());
    Ok(())
}
