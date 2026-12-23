use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};

use super::{Ticket, Words, check, pipe};

const ROOT: &str = "/sysroot";
const VAR: &str = "/sysroot/state/os/default/var/lib";
const FILES: [&str; 3] = ["passwd", "group", "shadow"];

fn database() -> Result<(PathBuf, [u8; 32])> {
    let mut deployments = fs::read_dir("/sysroot/state/deploy")?;
    let etc = deployments
        .next()
        .context("Missing deployment")??
        .path()
        .join("etc");
    ensure!(
        deployments.next().is_none() && etc.canonicalize()? == etc,
        "Unexpected deployment"
    );
    let mut hash = Sha256::new();
    for name in FILES {
        let file = etc.join(name);
        ensure!(file.symlink_metadata()?.is_file(), "Missing local accounts");
        hash.update(Sha256::digest(fs::read(file)?));
    }
    Ok((etc, hash.finalize().into()))
}

fn mount(system: &Path, options: &str) -> Result<()> {
    check(
        Command::new("/usr/bin/mount")
            .args(["-t", "btrfs", "-o", options])
            .arg(system)
            .arg(ROOT),
    )
}

pub(super) fn fingerprint(system: &Path) -> Result<[u8; 32]> {
    mount(system, "ro,rescue=nologreplay,nosuid,noexec,nodev")?;
    let result = database();
    check(Command::new("/usr/bin/umount").arg(ROOT))?;
    Ok(result?.1)
}

pub(super) fn finish(system: &Path, ticket: &Ticket, keys: &[Words]) -> Result<()> {
    mount(system, "nosuid,noexec,nodev")?;
    let (etc, digest) = database()?;
    ensure!(ticket.accounts == Some(digest), "Account database changed");
    ensure!(
        Path::new(VAR).canonicalize()? == Path::new(VAR),
        "Unexpected machine directory"
    );
    for name in FILES {
        let target = Path::new("/etc").join(name);
        if !target.try_exists()? {
            fs::File::create(&target)?;
        }
        check(
            Command::new("/usr/bin/mount")
                .arg("--bind")
                .arg(etc.join(name))
                .arg(target),
        )?;
    }
    fs::create_dir_all("/var/lib")?;
    fs::create_dir_all("/var/home")?;
    check(Command::new("/usr/bin/mount").args(["--bind", VAR, "/var/lib"]))?;
    let importing = Path::new("/sysroot/luft-importing").try_exists()?;
    if !importing && !Path::new("/sysroot/luft-accounts").try_exists()? {
        pipe(
            Command::new("/usr/bin/trustctl")
                .args(["encryption", "convert-machine"])
                .arg(ticket.machine()?.to_string())
                .arg("--resume"),
            &[&keys[0]],
        )?;
    }
    {
        let size = fs::read_to_string(ticket_size(ticket)?)?
            .trim()
            .parse::<u64>()?
            / 2048;
        let secrets = keys.iter().map(|key| key.as_slice()).collect::<Vec<_>>();
        pipe(
            Command::new("/usr/bin/trustctl")
                .args(["encryption", "import-accounts", "--size-mib"])
                .arg(size.to_string())
                .args(ticket.people.keys()),
            &secrets,
        )?;
    }
    check(Command::new("/usr/bin/setfiles").args([
        "-F",
        "/file_contexts",
        "/sysroot/luft-accounts",
        "/var/lib/luft-accounts",
    ]))?;
    for name in FILES {
        check(Command::new("/usr/bin/umount").arg(Path::new("/etc").join(name)))?;
    }
    check(Command::new("/usr/bin/umount").arg("/var/lib"))?;
    check(Command::new("/usr/bin/umount").arg(ROOT))
}

fn ticket_size(ticket: &Ticket) -> Result<PathBuf> {
    let device = ticket.partition(true)?.canonicalize()?;
    Ok(Path::new("/sys/class/block")
        .join(device.file_name().context("Missing machine disk")?)
        .join("size"))
}
