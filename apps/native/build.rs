use std::process::Command;

fn main() {
    let out = std::env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    for path in [
        "src",
        "build.ts",
        "tsconfig.json",
        "../../packages/porcelain",
        "../../packages/web/taskbar/src",
        "../system/settings/src/lib/panels/personalization/appearance/taskbar/gust/options.ts",
        "../system/settings/src/lib/panels/devices/display/layout.ts",
        "../../packages/i18n/src",
        "../../packages/symbols/src",
        "../../packages/symbols/components",
        "../../packages/symbols/drawings",
        "../../../adler/packages/adler/src",
        "../../../adler/packages/adler/tailwind",
    ] {
        println!("cargo::rerun-if-changed={path}");
    }
    let apps = ["settings", "rover", "schelf"];
    for app in apps {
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
