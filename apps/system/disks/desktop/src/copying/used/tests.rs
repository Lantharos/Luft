use std::path::Path;
use std::process::Command;
use std::sync::atomic::AtomicBool;

use super::*;
use crate::copying::transfer::{length, transfer};

const MIB: u64 = 1024 * 1024;

fn run(program: &str, arguments: &[&str]) {
    let output = Command::new(program).args(arguments).output().unwrap();
    assert!(
        output.status.success(),
        "{program}: {}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
}

fn contents(length: u32, seed: u32) -> Vec<u8> {
    (0..length)
        .map(|byte| (byte.wrapping_mul(seed) >> 11) as u8)
        .collect()
}

fn survives_on_ext4(blocks: &str) {
    let scratch = tempfile::tempdir().unwrap();
    let path = |name: &str| scratch.path().join(name).to_str().unwrap().to_owned();
    let files = scratch.path().join("files");
    std::fs::create_dir(&files).unwrap();
    for (name, seed) in [("one", 7), ("two", 13), ("three", 101)] {
        std::fs::write(files.join(name), contents(9_000_000, seed)).unwrap();
    }
    let (source, copy) = (path("source"), path("copy"));
    let size = 1024 * MIB;
    let (from, to) = (
        File::create_new(&source).unwrap(),
        File::create_new(&copy).unwrap(),
    );
    from.set_len(size).unwrap();
    to.set_len(size).unwrap();
    run(
        "mkfs.ext4",
        &["-q", "-b", blocks, "-d", files.to_str().unwrap(), &source],
    );

    let from = File::open(&source).unwrap();
    let spans = spans(&from, "ext4", size);
    assert!(length(&spans) < size / 2, "{} copied", length(&spans));
    for start in (0..size).step_by(MIB as usize) {
        to.write_all_at(&vec![0xee; MIB as usize], start).unwrap();
    }
    transfer(&from, &to, &spans, &AtomicBool::new(false), |_| {}).unwrap();

    run("e2fsck", &["-fn", &copy]);
    let out = path("out");
    std::fs::create_dir(&out).unwrap();
    run("debugfs", &["-R", &format!("rdump / {out}"), &copy]);
    for (name, seed) in [("one", 7), ("two", 13), ("three", 101)] {
        let copied = std::fs::read(Path::new(&out).join(name)).unwrap();
        assert!(copied == contents(9_000_000, seed), "{name}");
    }
}

#[test]
fn a_mostly_empty_ext4_partition_survives_copying_only_whats_used() {
    survives_on_ext4("4096");
    survives_on_ext4("1024");
}

#[test]
fn stretches_join_across_short_gaps_and_stop_at_the_end() {
    let spans = vec![
        8 * MIB..9 * MIB,
        0..10,
        20..30,
        9 * MIB..40 * MIB,
        50 * MIB..51 * MIB,
    ];
    assert_eq!(joined(spans, 20 * MIB), [0..30, 8 * MIB..20 * MIB]);
}
