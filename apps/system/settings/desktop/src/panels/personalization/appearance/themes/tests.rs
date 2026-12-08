use std::cell::RefCell;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::rc::Rc;

use gio::prelude::*;
use serde_json::json;
use tempfile::TempDir;

use super::archive;
use super::files::stored;
use super::keys::{BACKGROUND, Group, KESTREL, Kind, PICTURE, PICTURE_DARK, SHUFFLE};
use super::ops::keep;
use super::settings::{Source, Values};
use super::store::{self, Folders};

const SCHEMA: &str = "com.lantharos.settings.theme-test";
const GROUPS: &[Group] = &[Group {
    schema: SCHEMA,
    keys: &["scheme", "size", "factor", "focus", "unknown"],
}];
const SCHEMA_XML: &str = r#"<schemalist>
  <schema id="com.lantharos.settings.theme-test" path="/com/lantharos/settings/theme-test/">
    <key name="scheme" type="s"><default>'light'</default></key>
    <key name="size" type="i"><default>48</default></key>
    <key name="factor" type="d"><default>1.0</default></key>
    <key name="focus" type="(dd)"><default>(0.5, 0.5)</default></key>
    <key name="behaviour" type="b"><default>false</default></key>
  </schema>
</schemalist>"#;

fn source(folder: &Path) -> Source {
    fs::write(folder.join(format!("{SCHEMA}.gschema.xml")), SCHEMA_XML).unwrap();
    let compiled = Command::new("glib-compile-schemas")
        .arg(folder)
        .status()
        .unwrap();
    assert!(compiled.success());
    let schemas = gio::SettingsSchemaSource::from_directory(folder, None, false).unwrap();
    Source::new(schemas, gio::memory_settings_backend_new())
}

fn values(entries: serde_json::Value) -> Values {
    serde_json::from_value(json!({ SCHEMA: entries })).unwrap()
}

fn folders(root: &Path) -> Folders {
    Folders {
        built_in: vec![root.join("built-in")],
        user: root.join("user"),
        state: root.join("user/.applied"),
    }
}

#[test]
fn capture_reads_only_the_listed_keys_the_schema_has() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    assert_eq!(
        source.capture(GROUPS),
        values(json!({ "scheme": "light", "size": 48, "factor": 1.0, "focus": [0.5, 0.5] }))
    );
}

#[test]
fn apply_sets_given_keys_and_resets_the_rest() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    source
        .apply(
            GROUPS,
            &values(json!({ "size": 64, "focus": [0.2, 0.8] })),
            &[],
        )
        .unwrap();
    source
        .apply(GROUPS, &values(json!({ "scheme": "dark" })), &[])
        .unwrap();
    assert_eq!(
        source.capture(GROUPS),
        values(json!({ "scheme": "dark", "size": 48, "factor": 1.0, "focus": [0.5, 0.5] }))
    );
}

#[test]
fn apply_touches_only_keys_that_change() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    let context = gio::glib::MainContext::new();
    context
        .with_thread_default(|| {
            let (settings, _) = source.open(SCHEMA).unwrap();
            source
                .apply(
                    GROUPS,
                    &values(json!({ "scheme": "dark", "size": 48 })),
                    &[],
                )
                .unwrap();
            assert!(settings.user_value("size").is_none());
            while context.iteration(false) {}

            let changed = Rc::new(RefCell::new(Vec::new()));
            let seen = changed.clone();
            settings.connect_changed(None, move |_, key| seen.borrow_mut().push(key.to_owned()));
            source
                .apply(
                    GROUPS,
                    &values(json!({ "scheme": "dark", "factor": 1.5 })),
                    &[],
                )
                .unwrap();
            while context.iteration(false) {}
            assert_eq!(*changed.borrow(), ["factor"]);
        })
        .unwrap();
}

#[test]
fn keys_left_to_the_desktop_are_neither_set_nor_reset() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    source
        .apply(GROUPS, &values(json!({ "size": 64 })), &[])
        .unwrap();
    let left = [(SCHEMA, "size")];
    let theme = values(json!({ "scheme": "dark" }));
    source.apply(GROUPS, &theme, &left).unwrap();
    assert_eq!(source.capture(GROUPS)[SCHEMA]["size"], 64);
    assert!(!source.resolve(GROUPS, &theme, &left).unwrap()[SCHEMA].contains_key("size"));
}

#[test]
fn a_value_of_the_wrong_type_stops_the_whole_theme() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    let theme = values(json!({ "scheme": "dark", "size": "large" }));
    assert!(source.resolve(GROUPS, &theme, &[]).is_err());
    assert!(source.apply(GROUPS, &theme, &[]).is_err());
    assert_eq!(
        source.capture(GROUPS),
        values(json!({ "scheme": "light", "size": 48, "factor": 1.0, "focus": [0.5, 0.5] }))
    );
}

#[test]
fn resolve_fills_defaults_and_matches_what_apply_stores() {
    let folder = TempDir::new().unwrap();
    let source = source(folder.path());
    let theme = values(json!({ "factor": 1, "scheme": "dark" }));
    let resolved = source.resolve(GROUPS, &theme, &[]).unwrap();
    assert_eq!(
        resolved,
        values(json!({ "scheme": "dark", "size": 48, "factor": 1.0, "focus": [0.5, 0.5] }))
    );
    source.apply(GROUPS, &theme, &[]).unwrap();
    assert_eq!(source.capture(GROUPS), resolved);
}

fn wallpaper_values(own: &Path, shared: &Path) -> Values {
    let own = stored(own, Kind::Uri);
    let shared = stored(shared, Kind::Uri);
    serde_json::from_value(json!({
        BACKGROUND: { PICTURE: own, PICTURE_DARK: shared },
        KESTREL: { SHUFFLE: "" },
    }))
    .unwrap()
}

#[test]
fn saved_themes_carry_their_own_wallpapers() {
    let root = TempDir::new().unwrap();
    let folders = folders(root.path());
    let shared = root.path().join("backgrounds");
    fs::create_dir_all(&shared).unwrap();
    let own = root.path().join("Harbour.jpg");
    fs::write(&own, b"picture").unwrap();
    let settings = wallpaper_values(&own, &shared.join("Sand.jpg"));

    keep(
        &folders,
        "harbour",
        "Harbour",
        settings.clone(),
        std::slice::from_ref(&shared),
    )
    .unwrap();

    let written = store::read(&folders.user.join("harbour")).unwrap();
    assert_eq!(written.name, "Harbour");
    assert_eq!(written.settings[BACKGROUND][PICTURE], "files/Harbour.jpg");
    assert_eq!(
        written.settings[BACKGROUND][PICTURE_DARK],
        settings[BACKGROUND][PICTURE_DARK]
    );
    let copy = folders.user.join("harbour/files/Harbour.jpg");
    assert_eq!(fs::read(&copy).unwrap(), b"picture");
    let found = folders.find("harbour").unwrap();
    assert_eq!(
        found.settings[BACKGROUND][PICTURE],
        stored(&copy, Kind::Uri)
    );
}

#[test]
fn exported_themes_install_under_a_free_id() {
    let root = TempDir::new().unwrap();
    let folders = folders(root.path());
    let own = root.path().join("Harbour.jpg");
    fs::write(&own, b"picture").unwrap();
    let settings = wallpaper_values(&own, &own);
    keep(&folders, "harbour", "Harbour", settings, &[]).unwrap();
    let exported = root.path().join("Harbour.luft-theme");
    archive::export(&folders.user.join("harbour"), &exported).unwrap();

    let schemas = TempDir::new().unwrap();
    let id = archive::install(&source(schemas.path()), &folders, &exported).unwrap();

    assert_eq!(id, "harbour-2");
    let installed = folders.find(&id).unwrap();
    assert_eq!(installed.name, "Harbour");
    let copy = folders.user.join("harbour-2/files/Harbour.jpg");
    assert_eq!(fs::read(&copy).unwrap(), b"picture");
    assert_eq!(
        installed.settings[BACKGROUND][PICTURE_DARK],
        stored(&copy, Kind::Uri)
    );
}

#[test]
fn new_ids_never_take_a_built_in_name() {
    let root = TempDir::new().unwrap();
    let folders = folders(root.path());
    fs::create_dir_all(root.path().join("built-in/concrete")).unwrap();
    assert_eq!(folders.free_id("Concrete"), "concrete-2");
    assert_eq!(folders.free_id("Été à Zürich"), "ete-a-zurich");
}
