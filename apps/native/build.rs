use adler_build::{App, Build};

fn main() {
    Build::new()
        .messages("../../packages/web/ui/locales")
        .app("barometer", App::from_toml("../system/barometer/App.toml"))
        .app(
            "chooser",
            App::new("com.lantharos.rover", "Rover")
                .entry("../system/rover/app/chooser/main.tsx")
                .size(1036, 672)
                .bindings("../system/rover/app/chooser/commands.ts")
                .messages("../system/rover/locales")
                .messages("../system/rover/desktop/locales"),
        )
        .app("disks", App::from_toml("../system/disks/App.toml"))
        .app("draft", App::from_toml("../system/draft/App.toml"))
        .app("keyboards", App::from_toml("../system/keyboards/App.toml"))
        .app("magpie", App::from_toml("../system/magpie/App.toml"))
        .app(
            "rover",
            App::from_toml("../system/rover/App.toml").messages("../system/rover/desktop/locales"),
        )
        .app(
            "schelf",
            App::from_toml("../system/schelf/App.toml").messages("../system/settings/locales"),
        )
        .app(
            "settings",
            App::from_toml("../system/settings/App.toml")
                .messages("../../packages/web/settings-pages/locales")
                .messages("../../packages/web/organization/locales"),
        )
        .app(
            "setup",
            App::from_toml("../system/setup/App.toml")
                .messages("../../packages/web/organization/locales"),
        )
        .app("terminal", App::from_toml("../system/terminal/App.toml"))
        .run();
    println!("cargo::rustc-link-arg-bins=-Wl,-z,pack-relative-relocs");
}
