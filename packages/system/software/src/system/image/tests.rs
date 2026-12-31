use super::notes::{Area, Section};
use super::*;

fn section(area: Area, title: &str, change: &str) -> Section {
    Section {
        area,
        title: title.into(),
        changes: vec![change.into()],
    }
}

fn deployments(fixture: &str) -> Deployments {
    Deployments(Host::parse(fixture).unwrap())
}

fn first() -> Release {
    Release {
        version: Some("1.1".into()),
        notes: Some(vec![section(
            Area::Desktop,
            "Desktop",
            "Faster startup and a fresher look.",
        )]),
        released: Some(1_791_987_953),
    }
}

fn second() -> Release {
    Release {
        version: Some("1.2".into()),
        notes: Some(vec![
            section(
                Area::Apps,
                "Settings",
                "Settings shows what's new in each update.",
            ),
            section(
                Area::System,
                "System",
                "Wi-Fi reconnects faster after sleep.",
            ),
        ]),
        released: Some(1_791_988_620),
    }
}

fn only(current: Release) -> Status {
    Status {
        current,
        staged: None,
        previous: None,
        returning: None,
        switching: None,
    }
}

#[test]
fn a_fresh_install_has_only_its_own_version() {
    assert_eq!(
        deployments(include_str!("fixtures/installed.json")).status(),
        only(first())
    );
}

#[test]
fn a_downloaded_update_waits_for_a_restart() {
    assert_eq!(
        deployments(include_str!("fixtures/staged.json")).status(),
        Status {
            staged: Some(second()),
            ..only(first())
        }
    );
}

#[test]
fn a_switch_to_the_nvidia_image_waits_for_a_restart() {
    assert_eq!(
        deployments(include_str!("fixtures/switching.json")).status(),
        Status {
            staged: Some(second()),
            switching: Some(Variant::Nvidia),
            ..only(first())
        }
    );
}

#[test]
fn after_updating_the_last_version_is_kept_to_go_back_to() {
    assert_eq!(
        deployments(include_str!("fixtures/updated.json")).status(),
        Status {
            previous: Some(first()),
            ..only(second())
        }
    );
}

#[test]
fn going_back_waits_for_a_restart() {
    assert_eq!(
        deployments(include_str!("fixtures/returning.json")).status(),
        Status {
            returning: Some(first()),
            ..only(second())
        }
    );
}

#[test]
fn an_update_is_new_until_it_is_downloaded() {
    let staged = deployments(include_str!("fixtures/staged.json"));
    let update = Update {
        release: second(),
        size: 0,
        layers: staged.0.staged.as_ref().unwrap().layers().to_vec(),
        signers: Vec::new(),
    };
    assert!(deployments(include_str!("fixtures/installed.json")).lacks(&update));
    assert!(!staged.lacks(&update));
}

#[test]
fn the_version_luft_went_back_from_is_not_offered_again() {
    let returned = deployments(include_str!("fixtures/updated.json"));
    let update = Update {
        release: first(),
        size: 0,
        layers: returned.0.rollback.as_ref().unwrap().layers().to_vec(),
        signers: Vec::new(),
    };
    assert!(!returned.lacks(&update));
}

fn following(image: &str) -> Deployments {
    let status = serde_json::json!({
        "host": {
            "spec": { "image": { "image": image, "transport": "registry" } },
            "status": { "booted": { "image": null } }
        }
    });
    deployments(&status.to_string())
}

#[test]
fn the_release_channel_comes_from_the_followed_tag() {
    const LUFT: &str = "ghcr.io/lantharos/luft";
    for (tag, channel) in [
        ("1-nightly", Some("nightly")),
        ("1-nightly-nvidia", Some("nightly")),
        ("2-nightly", Some("nightly")),
        ("1.2-nightly.21", Some("nightly")),
        ("1", Some("stable")),
        ("1-nvidia", Some("stable")),
        ("1.1", Some("stable")),
        ("dev", None),
    ] {
        assert_eq!(
            following(&format!("{LUFT}:{tag}")).channel(),
            channel,
            "{tag}"
        );
    }
    assert_eq!(following(&format!("{LUFT}@sha256:abc")).channel(), None);
}

fn published(version: &str, layers: &[String]) -> Image {
    let config = serde_json::json!({
        "config": { "Labels": { "org.opencontainers.image.version": version } },
        "rootfs": { "diff_ids": layers },
    });
    Image {
        config: serde_json::from_value(config).unwrap(),
        blobs: Vec::new(),
    }
}

#[test]
fn the_running_build_promoted_under_another_tag_only_retargets() {
    let installed = deployments(include_str!("fixtures/installed.json"));
    let promoted = published("1.1", installed.0.booted.layers());
    assert!(installed.retargets(&promoted));
    assert_eq!(
        installed.offer(&installed.followed().unwrap().clone(), &promoted),
        None
    );
}

#[test]
fn a_move_never_goes_to_an_older_version_or_the_one_already_staged() {
    let staged = deployments(include_str!("fixtures/staged.json"));
    let other = vec!["sha256:0d1e".to_owned()];
    assert!(staged.moves_to(&published("1.2", &other)));
    assert!(!staged.moves_to(&published("1.0", &other)));
    let next = staged.0.staged.as_ref().unwrap().layers();
    assert!(!staged.moves_to(&published("1.2", next)));
}
