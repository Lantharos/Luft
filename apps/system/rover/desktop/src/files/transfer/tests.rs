use std::fs;
use std::os::unix::fs::{FileTypeExt, MetadataExt, symlink};
use std::os::unix::net::UnixListener;
use std::path::Path;
use std::process::Command;
use std::time::{Duration, SystemTime};

use luft_app::Events;

use super::copy::copy_to;
use super::resolve::{Resolver, available_destination};
use super::tracker::{Mode, Tracker};
use super::{copy_all, copy_items, move_all};
use crate::files::operations::OperationsQueue;
use crate::history::{History, Step};

fn with_pipe_and_socket(folder: &Path) {
    fs::create_dir(folder).unwrap();
    fs::write(folder.join("file"), "contents").unwrap();
    let made = Command::new("mkfifo").arg(folder.join("pipe")).status();
    assert!(made.unwrap().success());
    drop(UnixListener::bind(folder.join("socket")).unwrap());
}

#[test]
fn a_folder_with_a_pipe_and_a_socket_is_copied_whole() {
    let scratch = tempfile::tempdir().unwrap();
    let (source, destination) = (scratch.path().join("tree"), scratch.path().join("there"));
    with_pipe_and_socket(&source);
    fs::create_dir(&destination).unwrap();
    let queue = OperationsQueue::new(Events::default());
    let mut tracker = Tracker::new(&queue, "", Mode::Copy, Resolver::default());

    copy_all(&vec![(source, destination.clone())], &mut tracker).unwrap();

    let kind = |name: &str| {
        fs::symlink_metadata(destination.join("tree").join(name))
            .unwrap()
            .file_type()
    };
    assert!(kind("file").is_file() && kind("pipe").is_fifo() && kind("socket").is_socket());
}

#[test]
fn a_move_that_stops_halfway_leaves_every_item_in_one_place() {
    let here = tempfile::tempdir().unwrap();
    let there = tempfile::tempdir_in("/dev/shm").unwrap();
    if fs::metadata(here.path()).unwrap().dev() == fs::metadata(there.path()).unwrap().dev() {
        return;
    }
    let moved = here.path().join("moved");
    with_pipe_and_socket(&moved);
    let missing = here.path().join("missing");
    let plan = [&moved, &missing].map(|source| (source.clone(), there.path().to_path_buf()));
    let queue = OperationsQueue::new(Events::default());
    let mut tracker = Tracker::new(&queue, "", Mode::Move, Resolver::default());

    assert!(move_all(&plan.to_vec(), &mut tracker).is_err());

    assert!(!moved.exists());
    assert_eq!(
        fs::read_to_string(there.path().join("moved/file")).unwrap(),
        "contents"
    );
    assert!(matches!(tracker.steps.as_slice(), [Step::Moved { from, .. }] if *from == moved));
}

#[test]
fn an_original_that_changed_during_a_move_stays() {
    let scratch = tempfile::tempdir().unwrap();
    let there = scratch.path().join("there");
    fs::create_dir(&there).unwrap();
    let queue = OperationsQueue::new(Events::default());
    let mut tracker = Tracker::new(&queue, "", Mode::Move, Resolver::default());
    for name in ["edited", "grown", "untouched"] {
        let folder = scratch.path().join(name);
        with_pipe_and_socket(&folder);
        symlink("file", folder.join("link")).unwrap();
        copy_to(&folder, there.join(name), true, &mut tracker).unwrap();
    }
    fs::write(scratch.path().join("edited/file"), "contents, edited").unwrap();
    fs::write(scratch.path().join("grown/new"), "new").unwrap();

    tracker.let_go().unwrap_err();

    assert!(scratch.path().join("edited/file").exists());
    assert!(scratch.path().join("grown/new").exists());
    assert!(!scratch.path().join("untouched").exists());
    assert!(there.join("untouched/file").exists());
    assert_eq!(tracker.steps.len(), 1);
}

#[test]
fn a_folder_is_not_copied_into_itself_through_a_link() {
    let scratch = tempfile::tempdir().unwrap();
    let folder = scratch.path().join("folder");
    fs::create_dir_all(folder.join("inside")).unwrap();
    let link = scratch.path().join("link");
    symlink(&folder, &link).unwrap();
    let text = |path: &Path| path.to_string_lossy().into_owned();
    let events = Events::default();
    let queue = OperationsQueue::new(events.clone());
    let history = History::new(events, queue.clone());

    copy_items(
        vec![text(&folder)],
        text(&link.join("inside")),
        &queue,
        &history,
    )
    .unwrap_err();
}

#[test]
fn a_copied_folder_keeps_its_date() {
    let scratch = tempfile::tempdir().unwrap();
    let (source, destination) = (scratch.path().join("old"), scratch.path().join("there"));
    fs::create_dir(&destination).unwrap();
    fs::create_dir(&source).unwrap();
    fs::write(source.join("file"), "contents").unwrap();
    let date = SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000_000);
    let folder = fs::File::open(&source).unwrap();
    folder.set_modified(date).unwrap();
    let queue = OperationsQueue::new(Events::default());
    let mut tracker = Tracker::new(&queue, "", Mode::Copy, Resolver::default());

    copy_all(&vec![(source, destination.clone())], &mut tracker).unwrap();

    let copied = fs::metadata(destination.join("old")).unwrap();
    assert_eq!(copied.modified().unwrap(), date);
}

#[test]
fn a_second_copy_is_numbered_in_front_of_the_whole_ending() {
    let scratch = tempfile::tempdir().unwrap();
    let numbered = |name: &str| {
        let taken = available_destination(&scratch.path().join(name), scratch.path()).unwrap();
        taken.file_name().unwrap().to_str().unwrap().to_owned()
    };
    for file in ["backup.tar.gz", "photo.jpg", "photo.jpg.age", ".profile"] {
        fs::write(scratch.path().join(file), "").unwrap();
    }
    fs::create_dir(scratch.path().join("v1.2")).unwrap();

    assert_eq!(numbered("backup.tar.gz"), "backup (1).tar.gz");
    assert_eq!(numbered("photo.jpg"), "photo (1).jpg");
    assert_eq!(numbered("photo.jpg.age"), "photo (1).jpg.age");
    assert_eq!(numbered(".profile"), ".profile (1)");
    assert_eq!(numbered("v1.2"), "v1.2 (1)");
}
