use std::cell::Cell;
use std::path::Path;
use std::time::Duration;

use anyhow::Result;

use super::drive::target::Mounted;
use super::newest;
use crate::config::Image;
use crate::system::command::{Tool, finished};
use crate::system::mount;
use crate::system::used_space;

const POLL: Duration = Duration::from_millis(500);
const SCRATCH: &str = "luft-install-scratch";
const REPOSITORY: &str = "composefs";
const LARGE_TEMPORARY_FILES: &str = "/var/tmp";
const GATHERED: f64 = 0.9;
const LEAST_LEFT_TO_BOOTC: u64 = 20;

fn command(source: &str, image: &Image, mounted: &Mounted) -> Tool {
    Tool::new("bootc")
        .args([
            "install",
            "to-filesystem",
            "--composefs-backend",
            "--skip-fetch-check",
            "--skip-finalize",
        ])
        .arg(format!("--source-imgref={source}"))
        .arg(format!("--target-imgref={}", image.target))
        .arg(format!("--root-mount-spec=UUID={}", mounted.root_uuid))
        .arg(mounted.root())
}

pub fn run(image: &Image, mounted: &Mounted, progress: impl Fn(f64)) -> Result<()> {
    let start = used_space(mounted.root()).unwrap_or(0);
    let scratch = mounted.root().join(SCRATCH);
    let copied = {
        let _left_to_bootc = left_to_bootc(&scratch)?;
        let _on_the_new_drive = mount::Mounted::new(
            &scratch.to_string_lossy(),
            "bind",
            Path::new(LARGE_TEMPORARY_FILES),
        )?;
        let shown = Cell::new(0.0);
        let source = newest::source(image, mounted.root(), &scratch, |done| {
            shown.set(GATHERED * done);
            progress(shown.get());
        });
        let repository = mounted.root().join(REPOSITORY);
        let _filled_for_bootc = repository
            .exists()
            .then(|| left_to_bootc(&repository))
            .transpose()?;
        copy(&source, image, mounted, (start, shown.get()), progress)
    };
    std::fs::remove_dir_all(&scratch)?;
    copied
}

/// Bind-mounts a folder onto itself, which bootc accepts in the otherwise empty root it installs to.
fn left_to_bootc(folder: &Path) -> Result<mount::Mounted> {
    mount::Mounted::new(&folder.to_string_lossy(), "bind", folder)
}

fn copy(
    source: &str,
    image: &Image,
    mounted: &Mounted,
    (start, shown_from): (u64, f64),
    progress: impl Fn(f64),
) -> Result<()> {
    let before = used_space(mounted.root()).unwrap_or(start);
    let gathered = before.saturating_sub(start);
    let expected = image
        .size
        .saturating_sub(gathered)
        .max(image.size / LEAST_LEFT_TO_BOOTC);
    let mut child = command(source, image, mounted).spawn()?;
    let mut shown = shown_from;
    while child.try_wait()?.is_none() {
        let written = used_space(mounted.root())
            .unwrap_or(before)
            .saturating_sub(before);
        let done = (written as f64 / expected as f64).min(1.0);
        shown = shown.max(shown_from + (1.0 - shown_from) * done);
        progress(shown);
        std::thread::sleep(POLL);
    }
    finished(child, "bootc")?;
    progress(1.0);
    Ok(())
}
