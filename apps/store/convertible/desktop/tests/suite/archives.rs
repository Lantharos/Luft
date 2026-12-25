use std::fs;
use std::io::Write;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::Path;

use crate::common::{job, run};
use tempfile::tempdir;

fn tree(root: &Path) -> Vec<(String, Vec<u8>)> {
    let mut files: Vec<_> = walkdir::WalkDir::new(root)
        .into_iter()
        .flatten()
        .filter(|entry| entry.file_type().is_file())
        .map(|entry| {
            (
                entry
                    .path()
                    .strip_prefix(root)
                    .unwrap()
                    .to_string_lossy()
                    .into_owned(),
                fs::read(entry.path()).unwrap(),
            )
        })
        .collect();
    files.sort();
    files
}

fn sample(root: &Path) -> std::path::PathBuf {
    let folder = root.join("photos");
    fs::create_dir_all(folder.join("deep/er")).unwrap();
    fs::write(folder.join("a.txt"), b"first").unwrap();
    fs::write(folder.join("deep/b.bin"), vec![7u8; 70_000]).unwrap();
    fs::write(folder.join("deep/er/c.txt"), b"third").unwrap();
    folder
}

#[test]
fn every_archive_format_round_trips_a_folder() {
    let work = tempdir().unwrap();
    let source = sample(work.path());
    let expected = tree(work.path());
    let formats = [
        ("zip", "out.zip"),
        ("7z", "out.7z"),
        ("tar", "out.tar"),
        ("tar.gz", "out.tar.gz"),
        ("tar.xz", "out.tar.xz"),
        ("tar.zst", "out.tar.zst"),
        ("tar.bz2", "out.tar.bz2"),
    ];
    for (id, name) in formats {
        let output = run(&job(&[&source], work.path(), name, id)).unwrap();
        assert!(fs::metadata(&output).unwrap().len() > 0);
        let target = tempdir().unwrap();
        let unpacked = run(&job(&[&output], target.path(), "unpacked", "folder")).unwrap();
        let found = tree(&unpacked);
        let source_files: Vec<_> = expected
            .iter()
            .filter(|(name, _)| name.starts_with("photos"))
            .cloned()
            .collect();
        assert_eq!(found, source_files, "{id}");
        fs::remove_file(output).unwrap();
    }
}

const ARCHIVES: [(&str, &str); 3] = [
    ("zip", "out.zip"),
    ("7z", "out.7z"),
    ("tar.gz", "out.tar.gz"),
];

fn project(root: &Path) -> std::path::PathBuf {
    let folder = root.join("project");
    fs::create_dir_all(folder.join("bin")).unwrap();
    fs::write(folder.join("bin/run"), b"#!/bin/sh\n").unwrap();
    fs::set_permissions(folder.join("bin/run"), fs::Permissions::from_mode(0o755)).unwrap();
    symlink("bin/run", folder.join("start")).unwrap();
    symlink("../bin", folder.join("bin/loop")).unwrap();
    folder
}

fn assert_project(folder: &Path, step: &str) {
    assert_eq!(
        fs::read_link(folder.join("start")).unwrap(),
        Path::new("bin/run"),
        "{step}"
    );
    assert_eq!(
        fs::read_link(folder.join("bin/loop")).unwrap(),
        Path::new("../bin"),
        "{step}"
    );
    let mode = fs::metadata(folder.join("start"))
        .unwrap()
        .permissions()
        .mode();
    assert_eq!(mode & 0o777, 0o755, "{step}");
}

#[test]
fn links_and_programs_survive_every_archive_and_the_way_between_them() {
    let work = tempdir().unwrap();
    let source = project(work.path());
    for (from, name) in ARCHIVES {
        let packed = run(&job(&[&source], work.path(), name, from)).unwrap();
        for (to, name) in ARCHIVES {
            let target = tempdir().unwrap();
            let again = run(&job(&[&packed], target.path(), name, to)).unwrap();
            let folder = run(&job(&[&again], target.path(), "unpacked", "folder")).unwrap();
            assert_project(&folder.join("project"), &format!("{from} to {to}"));
        }
        fs::remove_file(packed).unwrap();
    }
}

#[test]
fn hard_links_in_a_tar_still_lead_to_their_file() {
    let work = tempdir().unwrap();
    let archive = work.path().join("hard.tar");
    let mut builder = tar::Builder::new(fs::File::create(&archive).unwrap());
    let mut header = tar::Header::new_gnu();
    header.set_size(5);
    header.set_mode(0o644);
    builder
        .append_data(&mut header, "app/lib/real", b"hello".as_slice())
        .unwrap();
    let mut header = tar::Header::new_gnu();
    header.set_entry_type(tar::EntryType::Link);
    header.set_size(0);
    builder
        .append_link(&mut header, "app/share/other", "app/lib/real")
        .unwrap();
    builder.finish().unwrap();
    let folder = run(&job(&[&archive], work.path(), "unpacked", "folder")).unwrap();
    assert_eq!(fs::read(folder.join("app/share/other")).unwrap(), b"hello");
}

#[test]
fn nothing_is_unpacked_through_a_link() {
    let work = tempdir().unwrap();
    let outside = work.path().join("outside");
    fs::create_dir(&outside).unwrap();
    for second_is_link in [false, true] {
        let archive = work.path().join("evil.tar");
        let mut builder = tar::Builder::new(fs::File::create(&archive).unwrap());
        let link = |builder: &mut tar::Builder<fs::File>, path: &str, target: &Path| {
            let mut header = tar::Header::new_gnu();
            header.set_entry_type(tar::EntryType::Symlink);
            header.set_size(0);
            builder.append_link(&mut header, path, target).unwrap();
        };
        link(&mut builder, "way", &outside);
        if second_is_link {
            link(&mut builder, "way/planted", Path::new("/etc/hostname"));
        } else {
            let mut header = tar::Header::new_gnu();
            header.set_size(3);
            header.set_mode(0o644);
            builder
                .append_data(&mut header, "way/planted", b"bad".as_slice())
                .unwrap();
        }
        builder.finish().unwrap();
        assert!(run(&job(&[&archive], work.path(), "unpacked", "folder")).is_err());
        assert_eq!(fs::read_dir(&outside).unwrap().count(), 0);
    }
}

#[test]
fn files_with_the_same_name_all_stay_in_an_archive() {
    let work = tempdir().unwrap();
    let notes: Vec<_> = ["one", "two"]
        .map(|folder| {
            let folder = work.path().join(folder);
            fs::create_dir(&folder).unwrap();
            let path = folder.join("notes v1.2.txt");
            fs::write(&path, folder.as_os_str().as_encoded_bytes()).unwrap();
            path
        })
        .into();
    let packed = run(&job(
        &[&notes[0], &notes[1]],
        work.path(),
        "my.project.zip",
        "zip",
    ))
    .unwrap();
    let folder = run(&job(&[&packed], work.path(), "my.project", "folder")).unwrap();
    assert_eq!(folder, work.path().join("my.project"));
    for (note, name) in notes.iter().zip(["notes v1.2.txt", "notes v1.2 (1).txt"]) {
        assert_eq!(
            fs::read(note).unwrap(),
            fs::read(folder.join(name)).unwrap()
        );
    }
}

#[test]
fn archives_convert_directly_into_each_other() {
    let work = tempdir().unwrap();
    let source = sample(work.path());
    let zip = run(&job(&[&source], work.path(), "out.zip", "zip")).unwrap();
    let seven = run(&job(&[&zip], work.path(), "out.7z", "7z")).unwrap();
    let tar = run(&job(&[&seven], work.path(), "out.tar.zst", "tar.zst")).unwrap();
    let target = tempdir().unwrap();
    let unpacked = run(&job(&[&tar], target.path(), "unpacked", "folder")).unwrap();
    assert_eq!(tree(&unpacked).len(), 3);
    assert_eq!(
        fs::read(unpacked.join("photos/deep/b.bin")).unwrap().len(),
        70_000
    );
}

#[test]
fn entries_cannot_escape_the_output_folder() {
    let work = tempdir().unwrap();
    let archive = work.path().join("evil.zip");
    let mut writer = zip::ZipWriter::new(fs::File::create(&archive).unwrap());
    let options = zip::write::SimpleFileOptions::default();
    writer.start_file("../../escaped.txt", options).unwrap();
    writer.write_all(b"out").unwrap();
    writer.start_file("fine.txt", options).unwrap();
    writer.write_all(b"in").unwrap();
    writer.finish().unwrap();
    let target = tempdir().unwrap();
    let inner = target.path().join("a/b");
    fs::create_dir_all(&inner).unwrap();
    let unpacked = run(&job(&[&archive], &inner, "unpacked", "folder")).unwrap();
    assert!(unpacked.join("fine.txt").exists());
    assert!(!target.path().join("escaped.txt").exists());
    assert!(!inner.join("escaped.txt").exists());
}

#[test]
fn locked_archives_say_so() {
    let work = tempdir().unwrap();
    for name in ["locked.zip", "locked.7z"] {
        let failure = run(&job(
            &[&crate::common::fixture(name)],
            work.path(),
            "unpacked",
            "folder",
        ))
        .unwrap_err();
        assert!(
            failure.0.to_lowercase().contains("password"),
            "{name}: {failure}"
        );
    }
}
