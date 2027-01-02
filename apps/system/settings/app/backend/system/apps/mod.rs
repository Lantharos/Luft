pub mod defaults;
pub mod permissions;
pub mod startup;

use adler::Builder;

pub fn apps(app: Builder) -> Builder {
    app.plugin(defaults::defaults)
        .plugin(startup::startup)
        .plugin(permissions::permissions)
}
