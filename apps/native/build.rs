use adler_build::{App, Build};

/// The apps whose Rust side still talks to its interface through `bridge.rs`.
const BRIDGED: [(&str, &str); 10] = [
    ("settings", "Settings"),
    ("rover", "Rover"),
    ("schelf", "Schelf"),
    ("terminal", "Terminal"),
    ("barometer", "Barometer"),
    ("disks", "Disks"),
    ("keyboards", "Keyboards"),
    ("terrarium", "Terrarium"),
    ("chooser", "Rover"),
    ("kontur", "Kontur"),
];

fn main() {
    let mut build = Build::new().messages("../../packages/web/ui/locales").app(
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
