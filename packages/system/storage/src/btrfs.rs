use std::fmt::Write as _;
use std::fs::{self, File};
use std::io::{self, ErrorKind, Read, Seek};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::fs::{FallocateFlags, Mode, OFlags, fallocate, fstatvfs, openat, syncfs};
use rustix::ioctl::{Updater, ioctl, opcode};

const MIB: u64 = 1 << 20;
const LARGEST_CHUNK: u64 = 1 << 30;
const METADATA_TO_MOVE: u64 = 40 * MIB;

#[repr(C)]
struct Information {
    highest_device: u64,
    devices: u64,
    uuid: [u8; 16],
    rest: [u8; 992],
}

/// A mounted Btrfs volume.
pub struct Volume {
    root: File,
    kernel: PathBuf,
}

impl Volume {
    pub fn at(path: &Path) -> io::Result<Self> {
        let root = File::open(path)?;
        let mut information = Information {
            highest_device: 0,
            devices: 0,
            uuid: [0; 16],
            rest: [0; 992],
        };
        // SAFETY: BTRFS_IOC_FS_INFO reads and fills a btrfs_ioctl_fs_info_args, which Information
        // matches.
        unsafe {
            ioctl(
                &root,
                Updater::<{ opcode::read::<Information>(0x94, 31) }, _>::new(&mut information),
            )?;
        }
        let mut uuid = String::new();
        for (index, byte) in information.uuid.iter().enumerate() {
            if matches!(index, 4 | 6 | 8 | 10) {
                uuid.push('-');
            }
            let _ = write!(uuid, "{byte:02x}");
        }
        Ok(Self {
            root,
            kernel: Path::new("/sys/fs/btrfs").join(uuid),
        })
    }

    /// Has Btrfs move data out of half-empty chunks until the volume is unmounted, whenever less
    /// than ten chunks are left that metadata could grow into.
    ///
    /// Linux begins with it only after more than a chunk of data was deleted than written, which
    /// may never happen, so two chunks that were only set aside are deleted here.
    pub fn tidy(&self) -> io::Result<()> {
        let data = self.kernel.join("allocation/data");
        let periodic = data.join("periodic_reclaim");
        if fs::read_to_string(&periodic)? != "0\n" {
            return Ok(());
        }
        if !self.can_move()? {
            return Err(io::Error::new(
                ErrorKind::StorageFull,
                "too little metadata is left to move anything",
            ));
        }
        let spare = self.set_aside()?;
        fs::write(data.join("dynamic_reclaim"), "1")?;
        fs::write(&periodic, "1")?;
        if spare.is_some() {
            drop(spare);
            syncfs(&self.root)?;
        }
        Ok(())
    }

    fn size(&self) -> io::Result<u64> {
        let stats = fstatvfs(&self.root)?;
        Ok(stats.f_blocks * stats.f_frsize)
    }

    fn allocation(&self, name: &str) -> io::Result<u64> {
        fs::read_to_string(self.kernel.join("allocation").join(name))?
            .trim()
            .parse()
            .map_err(io::Error::other)
    }

    /// Moving a chunk takes metadata itself. Linux stops trying once that failed.
    fn can_move(&self) -> io::Result<bool> {
        let mut unallocated = self.size()?;
        for kind in ["data", "metadata", "system"] {
            unallocated -= self.allocation(&format!("{kind}/disk_total"))?;
        }
        let metadata = self.allocation("metadata/total_bytes")?;
        let taken = self.allocation("metadata/bytes_used")? + self.allocation("global_rsv_size")?;
        Ok(unallocated >= LARGEST_CHUNK || metadata >= taken + METADATA_TO_MOVE)
    }

    fn set_aside(&self) -> io::Result<Option<File>> {
        let stats = fstatvfs(&self.root)?;
        let size = 2 * LARGEST_CHUNK.min(self.size()? / 10);
        if stats.f_bavail * stats.f_frsize < 2 * size {
            return Ok(None);
        }
        let spare = openat(
            &self.root,
            ".",
            OFlags::TMPFILE | OFlags::WRONLY | OFlags::CLOEXEC,
            Mode::RUSR | Mode::WUSR,
        )?;
        for piece in 0..size.div_ceil(MIB) {
            fallocate(&spare, FallocateFlags::empty(), piece * MIB, MIB)?;
        }
        syncfs(&self.root)?;
        Ok(Some(spare.into()))
    }

    /// Whether Btrfs is moving chunks or changing devices. It refuses a new size, another device
    /// and swap files meanwhile.
    pub fn busy(&self) -> io::Result<bool> {
        self.wait(Duration::ZERO).map(|idle| !idle)
    }

    /// Waits until the volume isn't [`busy`](Self::busy), `longest` at most, and answers whether
    /// it is idle now.
    pub fn wait(&self, longest: Duration) -> io::Result<bool> {
        let mut operation = File::open(self.kernel.join("exclusive_operation"))?;
        let end = Instant::now() + longest;
        loop {
            let mut running = String::new();
            operation.rewind()?;
            operation.read_to_string(&mut running)?;
            if running == "none\n" {
                return Ok(true);
            }
            let left = end.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Ok(false);
            }
            let left = Timespec::try_from(left).map_err(io::Error::other)?;
            poll(&mut [PollFd::new(&operation, PollFlags::PRI)], Some(&left))?;
        }
    }
}
