use std::process::Command;

fn main() {
    let out = std::env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    for path in [
        "src",
        "build.ts",
        "collection.ts",
        "../system/settings/rows.ts",
        "../system/settings/src/lib/panels",
        "../system/settings/locales/en",
        "tsconfig.json",
        "../../packages/kontur",
        "../../packages/web/taskbar/src",
        "../../packages/web/settings-pages/locales/en/pages.ftl",
        "../../packages/web/organization/managed.ts",
        "../../packages/web/network/bridge/signal.ts",
        "../../packages/web/ui/src/security/strength/level.ts",
        "../../packages/i18n/src",
        "../../packages/symbols/src",
        "../../packages/symbols/components",
        "../../packages/symbols/drawings",
        "../../../adler/packages/adler/src",
        "../../../adler/packages/adler/tailwind",
    ] {
        println!("cargo::rerun-if-changed={path}");
    }
    let apps = ["settings", "rover", "schelf", "chooser", "kontur"];
    for app in &apps[..3] {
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
