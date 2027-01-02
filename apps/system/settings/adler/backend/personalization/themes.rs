use std::path::PathBuf;

use adler::{App, Builder, FileDialog, Topic, command, commands, topics};
use luft_i18n::t;
use settings_lib::L10N;
use settings_lib::themes::{self, Snapshot, Themes};

use super::super::outside;

/// The themes there are, and what the desktop looks like next to them.
static THEMES: Topic<Option<Themes>> = Topic::new("themes");

pub async fn load(app: &App) {
    let themes = themes::list()
        .await
        .inspect_err(|error| eprintln!("No themes: {error}"));
    app.send(&THEMES, &themes.ok());
}

/// Makes the desktop look like a theme, and gives what [`restore_look`] brings back.
#[command]
async fn apply_theme(app: App, id: String) -> Result<Snapshot, String> {
    let before = themes::apply(id).await?;
    load(&app).await;
    Ok(before)
}

#[command]
async fn restore_look(app: App, look: Snapshot) -> Result<(), String> {
    themes::restore(look).await?;
    load(&app).await;
    Ok(())
}

/// Keeps what the desktop looks like now as a theme.
#[command]
async fn save_theme(app: App, name: String) -> Result<(), String> {
    themes::save(name).await?;
    load(&app).await;
    Ok(())
}

/// Makes a theme what the desktop looks like now.
#[command]
async fn update_theme(app: App, id: String) -> Result<(), String> {
    themes::update(id).await?;
    load(&app).await;
    Ok(())
}

#[command]
async fn rename_theme(app: App, id: String, name: String) -> Result<(), String> {
    themes::rename(id, name).await?;
    load(&app).await;
    Ok(())
}

#[command]
async fn duplicate_theme(app: App, id: String) -> Result<(), String> {
    themes::duplicate(id).await?;
    load(&app).await;
    Ok(())
}

#[command]
async fn delete_theme(app: App, id: String) -> Result<(), String> {
    themes::delete(id).await?;
    load(&app).await;
    Ok(())
}

/// Makes a theme with a wallpaper and the colours in it.
#[command]
async fn make_theme(wallpaper: PathBuf, name: String) -> Result<(), String> {
    themes::from_wallpaper(wallpaper, name).await
}

/// Theme files, in a dialog that says what happens to them.
fn files(title: String) -> FileDialog {
    FileDialog::new()
        .title(title)
        .filter(t!(L10N, "desktop-themes-filter"), [themes::EXTENSION])
}

/// Saves a theme as a file, and says whether the person went through with it.
#[command]
async fn export_theme(app: App, id: String, name: String) -> adler::Result<bool> {
    let dialog = files(t!(L10N, "desktop-themes-export-title"))
        .name(format!("{name}.{}", themes::EXTENSION));
    let Some(target) = app.choose_save_path(dialog).await? else {
        return Ok(false);
    };
    themes::export(id, target).await?;
    Ok(true)
}

/// Adds the theme in a file, which the person picks unless it’s given, and gives its name.
#[command]
async fn import_theme(app: App, path: Option<PathBuf>) -> adler::Result<Option<String>> {
    let chosen = match path {
        Some(path) => Some(path),
        None => {
            app.choose_file(files(t!(L10N, "desktop-themes-import-title")))
                .await?
        }
    };
    let Some(file) = chosen else {
        return Ok(None);
    };
    let added = themes::import(file).await?;
    load(&app).await;
    Ok(Some(added))
}

pub fn themes(app: Builder) -> Builder {
    app.commands(outside(commands![
        apply_theme,
        restore_look,
        save_theme,
        update_theme,
        rename_theme,
        duplicate_theme,
        delete_theme,
        make_theme,
        export_theme,
        import_theme,
    ]))
    .topics(topics![THEMES])
}
