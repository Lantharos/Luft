mod buffer;
mod disk;
mod journal;
mod layout;

use crate::l10n::L10N;
use luft_i18n::t;
use std::path::Path;

use luft_app::dbus::objects::Objects;
use serde::Serialize;
use specta::Type;

use crate::udisks::{self, BLOCK, no_options};
use buffer::Buffer;
use disk::Disk;
use journal::{Edges, Journal, Move};

#[derive(Serialize, Type)]
pub struct MoveProgress {
    pub copied: u64,
    pub total: u64,
}

/// A move that was cut short and can be finished.
#[derive(Serialize, Type)]
pub struct InterruptedMove {
    pub id: String,
    pub drive: String,
    pub label: String,
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

fn begin(disk: &Disk, plan: Move) -> Result<Journal, String> {
    begin_in(&journal::folder(), disk, plan)
}

fn begin_in(folder: &Path, disk: &Disk, plan: Move) -> Result<Journal, String> {
    let from = plan.entry.offset;
    let edges = Edges {
        head: disk.read(from, plan.head())?,
        tail: disk.read(
            from + plan.tail_start(),
            plan.entry.size - plan.tail_start(),
        )?,
    };
    let journal = Journal::create(folder, plan, edges).map_err(|error| error.to_string())?;
    disk.write(from, &Buffer::zeroed(journal.edges.head.len()))?;
    disk.sync()?;
    Ok(journal)
}

/// Puts the partition in the table at `offset`, together with the ends that were kept apart.
async fn land(journal: Journal, offset: u64) -> Result<String, String> {
    let block = layout::settle(&journal.plan, offset).await?;
    let partition = Disk::open(&block).await?;
    blocking(move || {
        partition.restore(&journal.edges, journal.plan.tail_start())?;
        journal.finish().map_err(|error| error.to_string())
    })
    .await?;
    udisks::run(&block, BLOCK, "Rescan", &(no_options(),)).await?;
    Ok(block)
}

async fn carry_out(
    disk: Disk,
    mut journal: Journal,
    told: impl Fn(MoveProgress) + Send + 'static,
) -> Result<String, String> {
    layout::lift(&journal.plan).await?;
    let (journal, copied) = blocking(move || {
        let copied = disk.copy_body(&mut journal, told);
        Ok((journal, copied))
    })
    .await?;
    let Err(error) = copied else {
        let to = journal.plan.to;
        return land(journal, to).await;
    };
    if !journal.plan.overlaps() {
        let from = journal.plan.entry.offset;
        land(journal, from).await?;
    }
    Err(error)
}

/// Moves a partition to `offset` on its drive, and returns the block it has there.
pub async fn shift(
    block: &str,
    offset: u64,
    label: &str,
    told: impl Fn(MoveProgress) + Send + 'static,
) -> Result<String, String> {
    let (table, plan) = layout::plan(block, offset, label).await?;
    let uuid = udisks::objects()
        .await?
        .get(block, BLOCK)
        .and_then(|partition| partition.get::<String>("IdUUID"))
        .unwrap_or_default();
    let disk = Disk::open(&table).await?;
    let (disk, journal) = blocking(move || {
        let journal = begin(&disk, plan)?;
        Ok((disk, journal))
    })
    .await?;
    let moved = carry_out(disk, journal, told).await?;
    udisks::holds(&moved, &uuid).await?;
    Ok(moved)
}

/// The moves that were cut short and can still be finished.
pub fn interrupted(objects: &Objects) -> Vec<InterruptedMove> {
    journal::kept()
        .into_iter()
        .filter(|kept| !kept.running)
        .filter_map(|kept| {
            let found = layout::find(objects, &kept.plan)?;
            if !found.fits(&kept.plan, kept.copied) {
                journal::discard(&kept.id);
                return None;
            }
            Some(InterruptedMove {
                id: kept.id,
                drive: found.table,
                label: kept.plan.label,
            })
        })
        .collect()
}

/// Whether a partition of `drive` is being moved.
pub fn running(objects: &Objects, drive: &str) -> bool {
    journal::kept()
        .iter()
        .filter(|kept| kept.running)
        .filter_map(|kept| layout::find(objects, &kept.plan))
        .any(|found| found.table == drive)
}

pub async fn finish(id: &str, told: impl Fn(MoveProgress) + Send + 'static) -> Result<(), String> {
    let journal = Journal::open(&journal::folder(), id).map_err(|error| error.to_string())?;
    let found = layout::find(&udisks::objects().await?, &journal.plan)
        .filter(|found| found.fits(&journal.plan, journal.copied))
        .ok_or_else(|| t!(L10N, "disks-drive-gone"))?;
    let disk = Disk::open(&found.table).await?;
    carry_out(disk, journal, told).await.map(drop)
}

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::os::unix::fs::FileExt;

    use super::*;
    use layout::Entry;

    const MIB: u64 = 1024 * 1024;

    fn plan(to: u64) -> Move {
        Move {
            drive: String::new(),
            drive_size: 16 * MIB,
            label: "Data".to_owned(),
            entry: Entry {
                offset: 4 * MIB,
                size: 6 * MIB,
                kind: String::new(),
                name: String::new(),
                uuid: String::new(),
                flags: 0,
                gpt: true,
                logical: false,
            },
            to,
        }
    }

    fn drive(folder: &std::path::Path) -> (Disk, Vec<u8>) {
        let contents: Vec<u8> = (0..16 * MIB).map(|byte| (byte / 7 % 251) as u8).collect();
        let file = File::options()
            .read(true)
            .write(true)
            .create_new(true)
            .open(folder.join("drive"))
            .unwrap();
        file.write_all_at(&contents, 0).unwrap();
        (Disk::over(file), contents)
    }

    #[test]
    fn a_move_cut_off_while_overwriting_itself_finishes_from_the_journal() {
        let scratch = tempfile::tempdir().unwrap();
        let (disk, before) = drive(scratch.path());
        let journal = begin_in(scratch.path(), &disk, plan(3 * MIB)).unwrap();
        let body = journal.plan.body() as usize;
        let mut journal = journal;
        journal
            .stash(&before[5 * MIB as usize..5 * MIB as usize + body])
            .unwrap();
        disk.write(4 * MIB, &vec![0xee; 3 * MIB as usize]).unwrap();
        drop(journal);

        let id = journal::kept_in(scratch.path()).remove(0).id;
        let mut journal = Journal::open(scratch.path(), &id).unwrap();
        disk.copy_body(&mut journal, |_| {}).unwrap();
        disk.write(3 * MIB, &journal.edges.head).unwrap();
        disk.write(3 * MIB + journal.plan.tail_start(), &journal.edges.tail)
            .unwrap();

        assert_eq!(
            *disk.read(3 * MIB, 6 * MIB).unwrap(),
            before[4 * MIB as usize..10 * MIB as usize]
        );
    }

    #[test]
    fn a_running_move_isnt_taken_for_an_interrupted_one() {
        let scratch = tempfile::tempdir().unwrap();
        let (disk, _) = drive(scratch.path());
        let journal = begin_in(scratch.path(), &disk, plan(3 * MIB)).unwrap();
        assert!(journal::kept_in(scratch.path())[0].running);
        drop(journal);
        assert!(!journal::kept_in(scratch.path())[0].running);
    }

    #[test]
    fn a_move_to_free_space_elsewhere_carries_every_byte() {
        let scratch = tempfile::tempdir().unwrap();
        let (disk, before) = drive(scratch.path());
        let mut journal = begin_in(scratch.path(), &disk, plan(10 * MIB)).unwrap();
        disk.copy_body(&mut journal, |_| {}).unwrap();
        disk.write(10 * MIB, &journal.edges.head).unwrap();
        disk.write(10 * MIB + journal.plan.tail_start(), &journal.edges.tail)
            .unwrap();

        assert_eq!(
            *disk.read(10 * MIB, 6 * MIB).unwrap(),
            before[4 * MIB as usize..10 * MIB as usize]
        );
    }
}
