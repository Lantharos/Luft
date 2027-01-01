use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};

use luft_dbus::objects::Objects;
use luft_i18n::t;
use zbus::{OwnedObjectPath, OwnedVariant, Variant};

use crate::L10N;
use crate::udisks::system::SYSTEM_MOUNTS;
use crate::udisks::{
    self, BLOCK, ENCRYPTED, FILESYSTEM, Options, PARTITION, SWAP, TABLE, no_options, text_bytes,
};

type Configuration = Vec<(String, HashMap<String, OwnedVariant>)>;

const SYSTEM_TREES: &[&str] = &[
    "/usr", "/etc", "/boot", "/efi", "/sysroot", "/proc", "/sys", "/dev",
];

pub async fn mount(block: &str) -> Result<String, String> {
    udisks::call(block, FILESYSTEM, "Mount", &(no_options(),)).await
}

pub async fn unmount(block: &str) -> Result<(), String> {
    udisks::run(block, FILESYSTEM, "Unmount", &(no_options(),)).await
}

pub async fn set_label(block: &str, label: &str) -> Result<(), String> {
    udisks::run(block, FILESYSTEM, "SetLabel", &(label, no_options())).await
}

pub async fn release(block: &str) -> Result<(), String> {
    let objects = udisks::objects().await?;
    release_in(&objects, block).await
}

/// Frees a drive or a partition with everything on it, and returns the blocks
/// that were mounted.
pub async fn release_all(objects: &Objects, block: &str) -> Result<Vec<String>, String> {
    let mut blocks: Vec<String> = objects
        .get(block, TABLE)
        .and_then(|table| table.get::<Vec<OwnedObjectPath>>("Partitions"))
        .unwrap_or_default()
        .iter()
        .map(ToString::to_string)
        .collect();
    blocks.push(block.to_owned());
    for block in &blocks {
        release_in(objects, block).await?;
    }
    blocks.retain(|block| mounted(objects, block));
    Ok(blocks)
}

/// Mounts what `release_all` unmounted. One that won't can still be mounted by hand.
pub async fn mount_again(blocks: &[String]) {
    for block in blocks {
        let _ = mount(block).await;
    }
}

fn mounted(objects: &Objects, block: &str) -> bool {
    objects
        .get(block, FILESYSTEM)
        .and_then(|filesystem| filesystem.get::<Vec<Vec<u8>>>("MountPoints"))
        .is_some_and(|points| !points.is_empty())
}

pub async fn release_in(objects: &Objects, block: &str) -> Result<(), String> {
    if mounted(objects, block) {
        unmount(block).await?;
    }
    if objects
        .get(block, SWAP)
        .is_some_and(|swap| swap.flag("Active"))
    {
        udisks::run(block, SWAP, "Stop", &(no_options(),)).await?;
    }
    if objects.get(block, ENCRYPTED).is_some()
        && let Some(cleartext) = udisks::cleartext(objects, block)
    {
        Box::pin(release_in(objects, cleartext.path)).await?;
        udisks::run(block, ENCRYPTED, "Lock", &(no_options(),)).await?;
    }
    Ok(())
}

/// Removing what `/etc/fstab` and `/etc/crypttab` say about a block asks for
/// an administrator every time, so it is only asked for when they say anything.
pub fn tear_down(objects: &Objects, block: &str) -> Options<'static> {
    let mut options = no_options();
    if configured(objects, block) {
        options.insert("tear-down", Variant::from(true));
    }
    options
}

fn configured(objects: &Objects, block: &str) -> bool {
    let listed = |interface: &str, property: &str| {
        objects
            .get(block, interface)
            .and_then(|object| object.get::<Configuration>(property))
            .is_some_and(|items| !items.is_empty())
    };
    let partitions = objects
        .implementing(PARTITION)
        .filter(|partition| partition.link("Table").as_deref() == Some(block));
    listed(BLOCK, "Configuration")
        || listed(ENCRYPTED, "ChildConfiguration")
        || udisks::cleartext(objects, block)
            .into_iter()
            .chain(partitions)
            .any(|child| configured(objects, child.path))
}

fn resolved(path: &Path) -> PathBuf {
    path.ancestors()
        .find_map(|ancestor| {
            let real = ancestor.canonicalize().ok()?;
            Some(real.join(path.strip_prefix(ancestor).ok()?))
        })
        .unwrap_or_else(|| path.to_owned())
}

fn mountable(directory: &str) -> Result<(), String> {
    let typed = Path::new(directory);
    let plain = typed
        .components()
        .all(|part| matches!(part, Component::RootDir | Component::Normal(_)));
    if !typed.is_absolute() || !plain {
        return Err(t!(L10N, "luft-disks-mount-full-path"));
    }
    let real = resolved(typed);
    let covers_system = SYSTEM_MOUNTS.iter().any(|mount| {
        Path::new(mount).starts_with(typed) || resolved(Path::new(mount)).starts_with(&real)
    });
    let inside_system = SYSTEM_TREES
        .iter()
        .any(|tree| typed.starts_with(tree) || real.starts_with(tree));
    if covers_system || inside_system {
        return Err(t!(L10N, "luft-disks-mount-system-folder"));
    }
    if !luft_storage::holds_drives(typed) {
        return Err(t!(L10N, "luft-disks-mount-drive-folder"));
    }
    Ok(())
}

pub async fn set_startup(
    block: &str,
    directory: Option<&str>,
    read_only: bool,
) -> Result<(), String> {
    if let Some(directory) = directory {
        mountable(directory)?;
    }
    let objects = udisks::objects().await?;
    let target = objects
        .get(block, BLOCK)
        .ok_or_else(|| t!(L10N, "luft-disks-volume-gone"))?;
    let current = target
        .get::<Configuration>("Configuration")
        .unwrap_or_default()
        .into_iter()
        .find(|(kind, _)| kind == "fstab");
    let Some(directory) = directory else {
        if let Some(old) = current {
            udisks::run(
                block,
                BLOCK,
                "RemoveConfigurationItem",
                &(old, no_options()),
            )
            .await?;
        }
        return Ok(());
    };
    let uuid = target.get::<String>("IdUUID").unwrap_or_default();
    if uuid.is_empty() {
        return Err(t!(L10N, "luft-disks-mount-no-identifier"));
    }
    let options = if read_only {
        "nofail,x-gvfs-show,x-mount.mkdir,ro"
    } else {
        "nofail,x-gvfs-show,x-mount.mkdir"
    };
    let mut entry: HashMap<&str, Variant> = HashMap::new();
    entry.insert("fsname", Variant::from(text_bytes(&format!("UUID={uuid}"))));
    entry.insert("dir", Variant::from(text_bytes(directory)));
    entry.insert("type", Variant::from(text_bytes("auto")));
    entry.insert("opts", Variant::from(text_bytes(options)));
    entry.insert("freq", Variant::from(0_i32));
    entry.insert("passno", Variant::from(0_i32));
    let new = ("fstab", entry);
    match current {
        Some(old) => {
            udisks::run(
                block,
                BLOCK,
                "UpdateConfigurationItem",
                &(old, new, no_options()),
            )
            .await
        }
        None => udisks::run(block, BLOCK, "AddConfigurationItem", &(new, no_options())).await,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn startup_folders_stay_clear_of_the_system() {
        for allowed in ["/mnt/data", "/var/mnt/data"] {
            assert!(mountable(allowed).is_ok(), "{allowed}");
        }
        for refused in [
            "mnt/data",
            "/mnt/../etc",
            "/",
            "/home/someone/drive",
            "/var",
            "/boot",
            "/usr/share/data",
            "/etc/data",
            "/lib/data",
        ] {
            assert!(mountable(refused).is_err(), "{refused}");
        }
    }
}
