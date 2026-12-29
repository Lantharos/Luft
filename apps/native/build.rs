use std::process::Command;

fn main() {
    let out = std::env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    for path in [
        "src",
        "build.ts",
        "tsconfig.json",
        "../../packages/porcelain",
        "../../packages/web/taskbar/src",
        "../../packages/web/network/bridge/signal.ts",
        "../system/settings/src/lib/panels/personalization/appearance/scene/taskbar.ts",
        "../system/settings/src/lib/panels/personalization/appearance/lock/options.ts",
        "../system/settings/src/lib/components/pickers/color/oklch.ts",
        "../../packages/web/ui/src/security/strength/level.ts",
        "../system/settings/src/lib/panels/personalization/appearance/taskbar/gust/options.ts",
        "../system/settings/src/lib/panels/personalization/windows/options.ts",
        "../system/settings/src/lib/panels/personalization/extensions/visibility.ts",
        "../system/settings/src/lib/panels/personalization/extensions/labels.ts",
        "../system/settings/src/lib/panels/devices/display/layout.ts",
        "../system/settings/src/lib/panels/devices/printers",
        "../system/settings/src/lib/panels/system/language",
        "../system/settings/src/lib/panels/system/accounts/calendars",
        "../system/settings/src/lib/panels/devices/input/shortcuts/keys",
        "../system/schelf/src/lib/developer/pages/release/details.ts",
        "../system/rover/src/lib/file-manager/chooser-filter.ts",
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
