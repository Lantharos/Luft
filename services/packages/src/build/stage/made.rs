use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;

use super::super::resolve::rpm::Rpm;
use super::tree::Tree;
use super::{Layout, inside};

const MERGED: [&str; 2] = ["/usr", "/opt"];
const ALTERNATIVES: &str = "/etc/alternatives/";
const LEFT_OUT: [&str; 4] = [
    "/usr/lib/sysimage/",
    "/usr/lib/modules/",
    "/usr/share/selinux/packages/",
    "/usr/lib/sysusers.d/",
];

fn left_out(path: &str) -> bool {
    LEFT_OUT.iter().any(|prefix| path.starts_with(prefix))
}

/// Takes along what the packages' scriptlets made in /usr and /opt beside their own files,
/// such as the launchers apps link into /usr/bin and the policies they fill in, when it's new
/// to the system.
pub fn made(tree: &mut Tree, layout: &Layout, rpms: &[Rpm]) -> Result<()> {
    let owned: HashSet<&str> = rpms
        .iter()
        .flat_map(|rpm| &rpm.files)
        .map(|file| file.path.as_str())
        .collect();
    for top in MERGED {
        for path in layout.changed(top)? {
            let Some(name) = path.to_str() else {
                continue;
            };
            let kind = inside(layout.root, &path).symlink_metadata()?.file_type();
            if owned.contains(name)
                || left_out(name)
                || !(kind.is_file() || kind.is_dir() || kind.is_symlink())
                || tree.holds(&path)
                || inside(layout.lower, &path).symlink_metadata().is_ok()
            {
                continue;
            }
            tree.add(&path, &path)?;
        }
    }
    Ok(())
}

/// Where a link that goes through /etc/alternatives, as `alternatives --install` makes them,
/// leads in the build root.
fn chosen(root: &Path, mut target: PathBuf) -> PathBuf {
    while target.starts_with(ALTERNATIVES) {
        match fs::read_link(inside(root, &target)) {
            Ok(next) => target = next,
            Err(_) => break,
        }
    }
    target
}

/// Points the extension's links through /etc/alternatives straight at the program chosen in
/// the build root, such as /usr/bin/ld at ld.bfd, since /etc stays the computer's own.
pub fn alternatives(tree: &mut Tree, layout: &Layout) {
    for target in tree.links() {
        *target = chosen(layout.root, std::mem::take(target));
    }
}
