use std::fs;
use std::os::unix::fs::MetadataExt;

use luft_app::Events;

use super::move_all;
use super::resolve::Resolver;
use super::tracker::{Mode, Tracker};
use crate::files::operations::OperationsQueue;
use crate::history::Step;

#[test]
fn a_move_that_stops_halfway_leaves_every_item_in_one_place() {
    let here = tempfile::tempdir().unwrap();
    let there = tempfile::tempdir_in("/dev/shm").unwrap();
    if fs::metadata(here.path()).unwrap().dev() == fs::metadata(there.path()).unwrap().dev() {
        return;
    }
    let moved = here.path().join("moved");
    fs::create_dir(&moved).unwrap();
    fs::write(moved.join("file"), "contents").unwrap();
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
