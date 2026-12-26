use std::fs::{File, OpenOptions};
use std::io::Read;
use std::ops::Range;
use std::os::fd::AsRawFd;
use std::os::unix::fs::{FileExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Context, Result};

use crate::drives::work;

const MAGIC: [u8; 6] = *b"LUKS\xba\xbe";
const BLOCK: usize = 4096;
/// Both headers and every keyslot, without the block that says there are any.
const KEYS: Range<u64> = BLOCK as u64..32 << 20;
const DISCARD: libc::c_ulong = 0x1277;

/// Whether the partition holds a volume.
pub fn in_use(partition: &Path) -> Result<bool> {
    let mut magic = [0; MAGIC.len()];
    File::open(partition)?.read_exact(&mut magic)?;
    Ok(magic == MAGIC)
}

fn zero(drive: &File, range: Range<u64>) -> Result<()> {
    static ZEROS: [u8; 1 << 20] = [0; 1 << 20];
    let mut at = range.start;
    while at < range.end {
        let length = (range.end - at).min(ZEROS.len() as u64);
        drive.write_all_at(&ZEROS[..length as usize], at)?;
        at += length;
    }
    Ok(drive.sync_all()?)
}

fn discard(drive: &File, range: Range<u64>) -> std::io::Result<()> {
    let span = [range.start, range.end - range.start];
    if unsafe { libc::ioctl(drive.as_raw_fd(), DISCARD as _, &raw const span) } != 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(())
}

/// Overwrites every key of the volume on the partition. The start of its header goes last, so
/// the volume counts as in use until then.
pub fn destroy(partition: &Path) -> Result<()> {
    let drive = OpenOptions::new()
        .write(true)
        .custom_flags(libc::O_EXCL)
        .open(partition)
        .context("The machine partition is still open")?;
    zero(&drive, KEYS)?;
    if let Err(error) = discard(&drive, KEYS.end..work::size_of(partition)) {
        eprintln!("The drive keeps the machine partition's unreadable data: {error}");
    }
    zero(&drive, 0..KEYS.start)
}
