pub mod accounts;
pub mod apps;
pub mod computer;
pub mod language;
pub mod updates;

use adler::Builder;

pub fn system(app: Builder) -> Builder {
    app.plugin(accounts::accounts)
        .plugin(apps::apps)
        .plugin(language::language)
        .plugin(computer::computer)
        .plugin(updates::updates)
}
