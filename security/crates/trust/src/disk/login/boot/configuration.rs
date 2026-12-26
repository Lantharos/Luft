use std::fs::{self, File, FileType};
use std::io::ErrorKind;
use std::os::unix::fs::{MetadataExt, symlink};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use luft_storage::PROTECTED;
use rustix::fs::CWD;
use rustix::mount::{
    MountPropagationFlags, MoveMountFlags, OpenTreeFlags, mount_bind, mount_change, move_mount,
    open_tree,
};

use super::{accounts, fstab};
use crate::paths;
use crate::system::host::command::Tool;

fn kind(path: &Path) -> Result<Option<FileType>> {
    match path.symlink_metadata() {
        Ok(info) => Ok(Some(info.file_type())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error).with_context(|| format!("Could not read {}", path.display())),
    }
}

fn blank(path: &Path) -> Result<bool> {
    Ok(match kind(path)? {
        None => true,
        Some(kind) if kind.is_dir() => fs::read_dir(path)?.next().is_none(),
        Some(kind) if kind.is_file() => path.symlink_metadata()?.len() == 0,
        Some(_) => false,
    })
}

pub(in crate::disk::login) fn set_aside(path: &Path) -> Result<()> {
    if let Ok(target) = fs::read_link(path) {
        fs::remove_file(path)?;
        eprintln!(
            "Removed the link from {} to {}",
            path.display(),
            target.display()
        );
        return Ok(());
    }
    let aside = (1..)
        .map(|number| PathBuf::from(format!("{}.left-out-{number}", path.display())))
        .find(|aside| aside.symlink_metadata().is_err())
        .context("No free name")?;
    fs::rename(path, &aside).with_context(|| format!("Could not set {} aside", path.display()))?;
    eprintln!("Left out {}, kept as {}", path.display(), aside.display());
    Ok(())
}

fn like_image(source: &Path, target: &Path) -> Result<()> {
    let wanted = source.symlink_metadata()?;
    let found = kind(target)?;
    if found == Some(wanted.file_type())
        && (!wanted.is_symlink() || fs::read_link(source)? == fs::read_link(target)?)
    {
        return Ok(());
    }
    if found.is_some() {
        set_aside(target)?;
    }
    if wanted.is_symlink() {
        symlink(fs::read_link(source)?, target)?;
    } else {
        if wanted.is_dir() {
            fs::create_dir(target)?;
        } else {
            File::create_new(target)?;
        }
        fs::set_permissions(target, wanted.permissions())?;
    }
    paths::copy_label(source, target)?;
    Ok(())
}

fn protect_tls(source: &Path, target: &Path) -> Result<()> {
    let certs = target.join("certs");
    let safe = |info: fs::Metadata| info.is_dir() && info.uid() == 0 && info.mode() & 0o022 == 0;
    if !certs.symlink_metadata().is_ok_and(safe) {
        if kind(&certs)?.is_some() {
            set_aside(&certs)?;
        }
        Tool::new("cp")
            .arg("--archive")
            .arg(source.join("certs"))
            .arg(&certs)
            .status()?;
    }
    let index = open_tree(
        CWD,
        &certs,
        OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC,
    )?;
    mount_bind(source, target)?;
    mount_change(target, MountPropagationFlags::PRIVATE)?;
    move_mount(
        index,
        "",
        CWD,
        &certs,
        MoveMountFlags::MOVE_MOUNT_F_EMPTY_PATH,
    )?;
    Ok(())
}

fn protect(name: &str, image: &Path, system: &Path) -> Result<()> {
    let source = image.join(name);
    let target = system.join(name);
    let Some(kind) = kind(&source)? else {
        return if blank(&target)? {
            Ok(())
        } else {
            set_aside(&target)
        };
    };
    if let Some(folder) = Path::new(name)
        .parent()
        .filter(|folder| !folder.as_os_str().is_empty())
    {
        like_image(&image.join(folder), &system.join(folder))?;
    }
    like_image(&source, &target)?;
    if kind.is_symlink() {
        Ok(())
    } else if name == "pki/tls" {
        protect_tls(&source, &target)
    } else {
        Ok(mount_bind(&source, &target)?)
    }
}

pub(super) fn apply(deployment: &Path) -> Result<()> {
    let image = deployment.join("etc");
    let system = Path::new("/sysroot/etc");
    ensure!(
        system.canonicalize()? == system && image.is_dir(),
        "Missing system configuration"
    );
    for name in PROTECTED {
        protect(name, &image, system).with_context(|| format!("Could not protect /etc/{name}"))?;
    }
    let accounts = system.join("passwd");
    like_image(&image.join("passwd"), &accounts)?;
    accounts::correct(&accounts, deployment)?;
    fstab::correct(&system.join("fstab"))
}
