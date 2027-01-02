use adler_build::{App, Build};

/// The apps whose Rust side still talks to its interface through `bridge.rs`.
const BRIDGED: [(&str, &str); 7] = [
    ("settings", "Settings"),
    ("schelf", "Schelf"),
    ("terminal", "Terminal"),
    ("barometer", "Barometer"),
    ("disks", "Disks"),
    ("keyboards", "Keyboards"),
    ("terrarium", "Terrarium"),
];

fn main() {
    let mut build = Build::new()
        .messages("../../packages/web/ui/locales")
        .app(
            "chooser",
            App::new("com.lantharos.rover", "Rover")
                .entry("../system/rover/adler/chooser/main.tsx")
                .size(1036, 672)
                .bindings("../system/rover/adler/chooser/commands.ts")
                .messages("../system/rover/locales")
                .messages("../system/rover/desktop/locales"),
        )
        .app(
            "rover",
            App::from_toml("../system/rover/App.toml").messages("../system/rover/desktop/locales"),
        )
        .app(
            "setup",
            App::from_toml("../system/setup/App.toml")
                .messages("../../packages/web/organization/locales"),
        );
    for (app, name) in BRIDGED {
        let id = format!("com.lantharos.{app}");
        build = build.app(app, App::new(id, name).entry(format!("src/{app}.ts")));
    }
    build.run();
    println!("cargo::rustc-link-arg-bins=-Wl,-z,pack-relative-relocs");
}
