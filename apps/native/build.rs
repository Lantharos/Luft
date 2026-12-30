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
        "../../packages/porcelain",
        "../../packages/web/taskbar/src",
        "../../packages/web/settings-pages/locales/en/pages.ftl",
        "../../packages/web/organization/managed.ts",
        "../../packages/web/network/bridge/signal.ts",
        "../system/settings/src/lib/components/pickers/color/oklch.ts",
        "../../packages/web/ui/src/security/strength/level.ts",
        "../system/schelf/src/lib/app/permissionRows.ts",
        "../system/schelf/src/lib/developer/pages/release/details.ts",
        "../system/schelf/src/lib/developer/pages/project/stats/scale.ts",
        "../system/rover/src/lib/file-manager/chooser-filter.ts",
        "../system/rover/src/lib/file-manager/listing/gallery.ts",
        "../system/rover/src/lib/file-manager/listing/grouping.ts",
        "../system/rover/src/lib/utils/classify.ts",
        "../../packages/i18n/src",
        "../../packages/symbols/src",
        "../../packages/symbols/components",
        "../../packages/symbols/drawings",
        "../../../adler/packages/adler/src",
        "../../../adler/packages/adler/tailwind",
    ] {
        println!("cargo::rerun-if-changed={path}");
    }
    let apps = ["settings", "rover", "schelf", "chooser"];
    for app in apps.iter().filter(|name| **name != "chooser") {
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
