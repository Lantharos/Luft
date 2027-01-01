use crate::l10n::L10N;
use luft_i18n::t;
use std::ops::Range;

use luft_app::dbus::objects::Objects;

use super::plan::moving;
use crate::udisks;
use crate::udisks::snapshot::{self, Drive, PartitionTable, Snapshot};
use crate::udisks::volumes::Volume;

const ALIGNMENT: u64 = 1024 * 1024;
const DOS_LIMIT: u64 = 2 * 1024 * 1024 * 1024 * 1024;

pub struct Guard {
    pub offset: u64,
    pub size: u64,
    pub system: bool,
    name: String,
    pub encrypted: bool,
    pub unlocked: bool,
    pub mounted: bool,
    room: Room,
}

pub struct Room {
    usable: Range<u64>,
    taken: Vec<Range<u64>>,
    extended: Option<Range<u64>>,
    /// The partition that's given another place, where it is now.
    own: Option<Range<u64>>,
}

impl Room {
    fn around(drive: &Drive, moving: Option<&Volume>) -> Self {
        let end = match drive.table {
            Some(PartitionTable::Gpt) => drive.size.saturating_sub(ALIGNMENT),
            _ => drive.size.min(DOS_LIMIT),
        };
        let span = |volume: &Volume| volume.offset..volume.offset + volume.size;
        let own = moving.map(span);
        Self {
            usable: own.as_ref().map_or(ALIGNMENT..end, |own| {
                own.start.min(ALIGNMENT)..own.end.max(end)
            }),
            taken: drive
                .volumes()
                .filter(|volume| moving.is_none_or(|moving| moving.block != volume.block))
                .map(span)
                .collect(),
            extended: drive
                .extended
                .as_ref()
                .map(|extended| extended.offset..extended.offset + extended.size),
            own,
        }
    }

    fn holds(&self, offset: u64, size: u64) -> bool {
        let Some(end) = offset.checked_add(size) else {
            return false;
        };
        let apart = |other: &Range<u64>| end <= other.start || other.end <= offset;
        self.usable.start <= offset
            && end <= self.usable.end
            && self.taken.iter().all(apart)
            && self.extended.as_ref().is_none_or(|extended| {
                apart(extended)
                    || (end <= extended.end && self.leaves_headers(extended, offset, end))
            })
    }

    /// Whether there's room in front of every partition inside an extended one for what the table
    /// says about it. One that was made with less keeps what it has.
    fn leaves_headers(&self, extended: &Range<u64>, offset: u64, end: u64) -> bool {
        let stays = self.own.as_ref().is_some_and(|own| own.start == offset);
        let grows = self.own.as_ref().is_none_or(|own| own.end < end);
        let before = self
            .taken
            .iter()
            .map(|other| other.end)
            .filter(|stop| *stop <= offset)
            .fold(extended.start, u64::max);
        let after = self
            .taken
            .iter()
            .map(|other| other.start)
            .filter(|start| end <= *start && *start < extended.end)
            .min();
        (stays || before + ALIGNMENT <= offset)
            && (!grows || after.is_none_or(|start| end + ALIGNMENT <= start))
    }

    pub fn free(&self, offset: u64, size: u64) -> Result<(), String> {
        if self.holds(offset, size) {
            return Ok(());
        }
        Err(t!(L10N, "disks-guard-space-taken"))
    }
}

fn writable(objects: &Objects, drive: &Drive) -> Result<(), String> {
    if drive.read_only {
        return Err(t!(
            L10N,
            "disks-guard-read-only",
            drive = drive.name.as_str()
        ));
    }
    settled(objects, drive)
}

/// Makes sure no partition of a drive is on its way to another place.
fn settled(objects: &Objects, drive: &Drive) -> Result<(), String> {
    if moving::running(objects, &drive.block) {
        return Err(t!(L10N, "disks-guard-moving", drive = drive.name.as_str()));
    }
    let interrupted = moving::interrupted(objects)
        .iter()
        .any(|pending| pending.drive == drive.block);
    if interrupted {
        return Err(t!(
            L10N,
            "disks-guard-move-interrupted",
            drive = drive.name.as_str()
        ));
    }
    Ok(())
}

fn found<'a>(snapshot: &'a Snapshot, block: &str) -> Result<(&'a Drive, &'a Volume), String> {
    snapshot
        .drives
        .iter()
        .find_map(|drive| {
            let volume = drive.volumes().find(|volume| volume.block == block)?;
            Some((drive, volume))
        })
        .ok_or_else(|| t!(L10N, "disks-partition-gone"))
}

fn display_name(volume: &Volume) -> String {
    let inner = volume
        .encryption
        .as_ref()
        .and_then(|encryption| encryption.cleartext.as_deref());
    [
        volume.label.as_str(),
        inner.map_or("", |inner| inner.label.as_str()),
    ]
    .into_iter()
    .find(|label| !label.is_empty())
    .unwrap_or(volume.device.as_str())
    .to_owned()
}

fn idle(objects: &Objects, drive: &Drive) -> Result<(), String> {
    writable(objects, drive)?;
    if drive.system {
        return Err(t!(
            L10N,
            "disks-guard-system-drive",
            drive = drive.name.as_str()
        ));
    }
    Ok(())
}

impl Guard {
    pub async fn table(table: &str) -> Result<Room, String> {
        let objects = udisks::objects().await?;
        let snapshot = snapshot::build(&objects);
        let drive = snapshot
            .drives
            .iter()
            .find(|drive| drive.block == table)
            .ok_or_else(|| t!(L10N, "disks-drive-gone"))?;
        writable(&objects, drive)?;
        Ok(Room::around(drive, None))
    }

    /// Makes sure a drive or a partition isn't one the computer runs from.
    pub async fn spare(block: &str) -> Result<(), String> {
        let objects = udisks::objects().await?;
        let snapshot = snapshot::build(&objects);
        match snapshot.drives.iter().find(|drive| drive.block == block) {
            Some(drive) => idle(&objects, drive),
            None => Self::within(&objects, &snapshot, block)?.changeable(),
        }
    }

    pub async fn volume(block: &str) -> Result<Self, String> {
        let objects = udisks::objects().await?;
        Self::within(&objects, &snapshot::build(&objects), block)
    }

    pub fn label(&self) -> &str {
        &self.name
    }

    /// Makes sure a partition can be read from end to end, and returns its size.
    pub async fn source(block: &str) -> Result<u64, String> {
        let objects = udisks::objects().await?;
        let snapshot = snapshot::build(&objects);
        let (drive, volume) = found(&snapshot, block)?;
        settled(&objects, drive)?;
        Self::over(drive, volume).changeable()?;
        Ok(volume.size)
    }

    fn within(objects: &Objects, snapshot: &Snapshot, block: &str) -> Result<Self, String> {
        let (drive, volume) = found(snapshot, block)?;
        writable(objects, drive)?;
        Ok(Self::over(drive, volume))
    }

    fn over(drive: &Drive, volume: &Volume) -> Self {
        let inside = volume
            .encryption
            .as_ref()
            .and_then(|encryption| encryption.cleartext.as_deref());
        Self {
            offset: volume.offset,
            size: volume.size,
            system: volume.in_use_by_system(),
            name: display_name(volume),
            encrypted: volume.encryption.is_some(),
            unlocked: inside.is_some(),
            mounted: !inside.unwrap_or(volume).mount_points.is_empty(),
            room: Room::around(drive, Some(volume)),
        }
    }

    pub fn fits(&self, offset: u64, size: u64) -> Result<(), String> {
        if self.room.holds(offset, size) {
            return Ok(());
        }
        Err(t!(
            L10N,
            "disks-guard-no-longer-fits",
            volume = self.name.as_str()
        ))
    }

    pub fn changeable(&self) -> Result<(), String> {
        if self.system {
            return Err(t!(
                L10N,
                "disks-guard-system-volume",
                volume = self.name.as_str()
            ));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GIB: u64 = 1 << 30;

    fn room(extended: Option<Range<u64>>) -> Room {
        Room {
            usable: ALIGNMENT..100 * GIB,
            taken: vec![ALIGNMENT..GIB, 40 * GIB..60 * GIB],
            extended,
            own: None,
        }
    }

    #[test]
    fn a_span_fits_only_in_space_no_other_partition_holds() {
        let room = room(None);
        assert!(room.holds(GIB, 39 * GIB));
        assert!(room.holds(60 * GIB, 40 * GIB));
        assert!(!room.holds(GIB, 39 * GIB + 1));
        assert!(!room.holds(39 * GIB, 22 * GIB));
        assert!(!room.holds(45 * GIB, GIB));
        assert!(!room.holds(GIB - 1, GIB));
        assert!(!room.holds(0, ALIGNMENT));
        assert!(!room.holds(60 * GIB, 40 * GIB + 1));
        assert!(!room.holds(u64::MAX, 2));
    }

    #[test]
    fn a_span_stays_on_one_side_of_the_extended_partition() {
        let room = room(Some(70 * GIB..90 * GIB));
        assert!(room.holds(60 * GIB, 10 * GIB));
        assert!(room.holds(71 * GIB, 19 * GIB));
        assert!(room.holds(90 * GIB, 10 * GIB));
        assert!(!room.holds(60 * GIB, 15 * GIB));
        assert!(!room.holds(85 * GIB, 10 * GIB));
    }

    #[test]
    fn partitions_inside_an_extended_one_leave_room_for_their_headers() {
        let mut room = room(Some(30 * GIB..80 * GIB));
        assert!(room.holds(30 * GIB + ALIGNMENT, GIB));
        assert!(!room.holds(30 * GIB, GIB));
        assert!(!room.holds(39 * GIB, GIB));
        assert!(!room.holds(60 * GIB, GIB));
        assert!(room.holds(60 * GIB + ALIGNMENT, 20 * GIB - ALIGNMENT));
        room.own = Some(60 * GIB..61 * GIB);
        assert!(room.holds(60 * GIB, 2 * GIB));
    }
}
