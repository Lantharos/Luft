use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{MetadataExt, PermissionsExt, symlink};
use std::os::unix::net::UnixListener;
use std::path::Path;

use super::copy::{Moved, copy, keep, let_go, move_to};
use super::place::Place;
use super::remove::remove;

fn place(path: &Path) -> std::io::Result<Place> {
    Place::find(path.as_os_str().as_bytes())
}

#[test]
fn refuses_a_way_through_a_link() {
    let scratch = tempfile::tempdir().unwrap();
    let root = scratch.path().canonicalize().unwrap();
    fs::create_dir(root.join("real")).unwrap();
    fs::write(root.join("real/file"), "kept").unwrap();
    symlink(root.join("real"), root.join("link")).unwrap();

    assert!(place(&root.join("real/file")).is_ok());
    assert!(place(&root.join("link/file")).is_err());
    assert!(place(&root.join("real/../real/file")).is_err());
}

#[test]
fn copies_moves_and_removes_links_as_links() {
    let scratch = tempfile::tempdir().unwrap();
    let root = scratch.path().canonicalize().unwrap();
    fs::create_dir_all(root.join("outside")).unwrap();
    fs::write(root.join("outside/precious"), "kept").unwrap();
    fs::create_dir_all(root.join("tree/inner")).unwrap();
    fs::write(root.join("tree/inner/file"), "contents").unwrap();
    fs::set_permissions(
        root.join("tree/inner/file"),
        fs::Permissions::from_mode(0o640),
    )
    .unwrap();
    symlink(root.join("outside"), root.join("tree/way-out")).unwrap();

    copy(
        &place(&root.join("tree")).unwrap(),
        &place(&root.join("copy")).unwrap(),
    )
    .unwrap();
    assert_eq!(
        fs::read_to_string(root.join("copy/inner/file")).unwrap(),
        "contents"
    );
    let mode = fs::metadata(root.join("copy/inner/file"))
        .unwrap()
        .permissions()
        .mode();
    assert_eq!(mode & 0o777, 0o640);
    assert!(
        fs::symlink_metadata(root.join("copy/way-out"))
            .unwrap()
            .is_symlink()
    );
    assert!(
        copy(
            &place(&root.join("tree")).unwrap(),
            &place(&root.join("copy")).unwrap()
        )
        .is_err()
    );
    assert!(root.join("copy/inner/file").exists());

    move_to(
        &place(&root.join("copy")).unwrap(),
        &place(&root.join("moved")).unwrap(),
    )
    .unwrap();
    assert!(
        move_to(
            &place(&root.join("tree")).unwrap(),
            &place(&root.join("moved")).unwrap()
        )
        .is_err()
    );

    remove(&place(&root.join("moved")).unwrap()).unwrap();
    assert!(!root.join("moved").exists());
    assert_eq!(
        fs::read_to_string(root.join("outside/precious")).unwrap(),
        "kept"
    );
}

#[test]
fn a_move_to_another_drive_lets_go_of_what_did_not_change() {
    let here = tempfile::tempdir().unwrap();
    let there = tempfile::tempdir_in("/dev/shm").unwrap();
    if fs::metadata(here.path()).unwrap().dev() == fs::metadata(there.path()).unwrap().dev() {
        return;
    }
    let copied = |name: &str| {
        let (from, to) = (here.path().join(name), there.path().join(name));
        fs::create_dir(&from).unwrap();
        fs::write(from.join("file"), "contents").unwrap();
        symlink("file", from.join("link")).unwrap();
        let Moved::Copied(seen) = move_to(&place(&from).unwrap(), &place(&to).unwrap()).unwrap()
        else {
            panic!("another drive needs a copy");
        };
        keep(&[to.as_os_str().as_bytes()]).unwrap();
        assert_eq!(fs::read_to_string(to.join("file")).unwrap(), "contents");
        (from, seen)
    };
    let (untouched, untouched_seen) = copied("untouched");
    let (edited, edited_seen) = copied("edited");
    let (grown, grown_seen) = copied("grown");
    fs::write(edited.join("file"), "contents, edited").unwrap();
    fs::write(grown.join("new"), "new").unwrap();

    let_go(&place(&untouched).unwrap(), untouched_seen).unwrap();
    let_go(&place(&edited).unwrap(), edited_seen).unwrap_err();
    let_go(&place(&grown).unwrap(), grown_seen).unwrap_err();

    assert!(!untouched.exists());
    assert!(edited.join("file").exists());
    assert!(grown.join("new").exists());
}

#[test]
fn a_copy_that_cannot_start_leaves_the_target_alone() {
    let scratch = tempfile::tempdir().unwrap();
    let root = scratch.path().canonicalize().unwrap();
    fs::create_dir(root.join("documents")).unwrap();
    fs::write(root.join("documents/thesis"), "kept").unwrap();
    fs::create_dir(root.join("far")).unwrap();
    let _socket = UnixListener::bind(root.join("socket")).unwrap();
    let target = || place(&root.join("documents")).unwrap();

    assert!(copy(&place(&root.join("gone")).unwrap(), &target()).is_err());
    assert!(copy(&place(&root.join("socket")).unwrap(), &target()).is_err());
    assert!(copy(&place(&root.join("far")).unwrap(), &target()).is_err());
    assert!(move_to(&place(&root.join("gone")).unwrap(), &target()).is_err());
    assert_eq!(
        fs::read_to_string(root.join("documents/thesis")).unwrap(),
        "kept"
    );
}

#[test]
fn a_copy_that_cannot_finish_is_taken_away() {
    let scratch = tempfile::tempdir().unwrap();
    let root = scratch.path().canonicalize().unwrap();
    fs::create_dir(root.join("tree")).unwrap();
    fs::write(root.join("tree/file"), "contents").unwrap();
    let _socket = UnixListener::bind(root.join("tree/socket")).unwrap();

    assert!(
        copy(
            &place(&root.join("tree")).unwrap(),
            &place(&root.join("copy")).unwrap()
        )
        .is_err()
    );
    assert!(!root.join("copy").exists());
}
