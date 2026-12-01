use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use anyhow::Result;
use luft_policy::Policy;

use crate::remove;

const APPLICATIONS: &str = "/run/luft/policy/share/applications";

/// Hides the apps the policy hides or blocks from Start, search and Open with: sessions read
/// this folder first, and a launcher here marked hidden stands for the app's own.
pub fn hide(policy: &Policy) -> Result<()> {
    let folder = Path::new(APPLICATIONS);
    fs::create_dir_all(folder)?;
    let apps = &policy.apps;
    let wanted: BTreeSet<String> = apps
        .hidden
        .iter()
        .chain(&apps.blocked)
        .map(|app| format!("{app}.desktop"))
        .collect();
    for entry in fs::read_dir(folder)?.flatten() {
        if !wanted.contains(entry.file_name().to_string_lossy().as_ref()) {
            remove(entry.path())?;
        }
    }
    for launcher in &wanted {
        let path = folder.join(launcher);
        if !path.exists() {
            fs::write(
                path,
                "[Desktop Entry]\nType=Application\nName=Hidden\nHidden=true\n",
            )?;
        }
    }
    Ok(())
}
