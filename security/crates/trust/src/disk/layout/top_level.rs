use std::path::{Path, PathBuf};

use anyhow::Result;

use crate::paths::{self, RUNTIME};
use crate::system::host::command::Tool;

const FOLDER: &str = "top-level";

pub struct TopLevel(PathBuf);

impl TopLevel {
    pub fn mount(source: &Path) -> Result<Self> {
        let path = Path::new(RUNTIME).join(FOLDER);
        paths::ensure_private(&path)?;
        Tool::new("mount")
            .args(["-t", "btrfs", "-o", "subvolid=5"])
            .arg(source)
            .arg(&path)
            .status()?;
        Ok(Self(path))
    }

    pub fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TopLevel {
    fn drop(&mut self) {
        let _ = Tool::new("umount").arg(&self.0).status();
    }
}
