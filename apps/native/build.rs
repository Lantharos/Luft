use std::process::Command;

fn main() {
    let out = std::env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    for path in [
        "src",
        "build.ts",
        "../system/settings/locales/en",
        "tsconfig.json",
        "../../../kontur/src",
        "../../../kontur/plugin",
        "../../../kontur/gallery",
        "../../../kontur/icons/symbols.json",
        "../../../kontur/locales",
        "../../packages/web/taskbar/src",
        "../../packages/web/settings-pages/locales/en/pages.ftl",
        "../../packages/web/organization/managed.ts",
        "../../packages/web/network/signal.ts",
        "../../packages/i18n/src",
        "../../../adler/packages/adler/src",
        "../../../adler/packages/adler/tailwind",
    ] {
        println!("cargo::rerun-if-changed={path}");
    }
    println!("cargo::rustc-link-arg-bins=-Wl,-z,pack-relative-relocs");
    let apps = [
        "settings",
        "rover",
        "schelf",
        "terminal",
        "barometer",
        "disks",
        "keyboards",
        "terrarium",
        "setup",
        "chooser",
        "kontur",
    ];
    for app in &apps[..9] {
        println!("cargo::rerun-if-changed=../system/{app}/adler");
    }
    let status = Command::new("bun")
        .args(["run", "build.ts", &out])
        .args(apps)
        .status()
        .expect("building the interfaces needs Bun");
    assert!(status.success(), "the interfaces failed to build");
    for app in apps {
        adler_engine::compile(&out, app);
    }
}
