use adler_build::{App, Build};

/// The apps whose Rust side still talks to its interface through `bridge.rs`.
const BRIDGED: [(&str, &str); 1] = [("schelf", "Schelf")];

fn main() {
    let mut build = Build::new()
        .messages("../../packages/web/ui/locales")
        .app("barometer", App::from_toml("../system/barometer/App.toml"))
        .app(
            "chooser",
            App::new("com.lantharos.rover", "Rover")
                .entry("../system/rover/adler/chooser/main.tsx")
                .size(1036, 672)
                .bindings("../system/rover/adler/chooser/commands.ts")
                .messages("../system/rover/locales")
                .messages("../system/rover/desktop/locales"),
        )
        .app("disks", App::from_toml("../system/disks/App.toml"))
        .app("keyboards", App::from_toml("../system/keyboards/App.toml"))
        .app(
            "rover",
            App::from_toml("../system/rover/App.toml").messages("../system/rover/desktop/locales"),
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
        .app("terrarium", App::from_toml("../system/terrarium/App.toml"));
    for (app, name) in BRIDGED {
        let id = format!("com.lantharos.{app}");
        build = build.app(app, App::new(id, name).entry(format!("src/{app}.ts")));
    }
    build.run();
    println!("cargo::rustc-link-arg-bins=-Wl,-z,pack-relative-relocs");
}
