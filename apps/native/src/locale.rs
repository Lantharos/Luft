use std::fs;
use std::path::Path;

#[derive(serde::Serialize)]
pub struct Messages {
    language: &'static str,
    source: String,
}

fn append(source: &mut String, path: &Path) -> std::io::Result<()> {
    source.push_str(&fs::read_to_string(path)?);
    source.push('\n');
    Ok(())
}

pub fn load(app: &str) -> std::io::Result<Messages> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let app_dir = root.join("../system").join(app);
    let locales = app_dir.join("locales");
    let language = luft_i18n::negotiate(&luft_i18n::requested());
    let mut folders = vec![root.join("../../packages/web/ui/locales"), locales];
    if app == "settings" {
        folders.push(root.join("../../packages/web/settings-pages/locales"));
    }
    let mut source = String::new();
    let own = app_dir.join("adler/en.ftl");
    if own.is_file() {
        append(&mut source, &own)?;
    }
    let translation = (language != "en").then_some(language);
    for tag in std::iter::once("en").chain(translation) {
        for folder in &folders {
            let dir = folder.join(tag);
            if dir.is_dir() {
                for entry in fs::read_dir(dir)? {
                    let path = entry?.path();
                    if path.extension().is_some_and(|ext| ext == "ftl") {
                        append(&mut source, &path)?;
                    }
                }
            }
        }
    }
    Ok(Messages { language, source })
}
