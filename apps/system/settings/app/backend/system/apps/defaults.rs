use adler::{App, Builder, Topic, Type, command, commands, topics};
use gio::{AppInfo, glib, prelude::*};
use serde::{Deserialize, Serialize};

use super::super::super::outside;

/// Which apps open things, for everything an app can open.
static DEFAULTS: Topic<[Handler]> = Topic::new("default-apps");

#[derive(Serialize, Deserialize, Type, Clone, Copy)]
#[serde(rename_all = "kebab-case")]
enum Category {
    Browser,
    Email,
    Calendar,
    Music,
    Videos,
    Photos,
    TextEditor,
    Files,
    Archives,
}

const CATEGORIES: [Category; 9] = [
    Category::Browser,
    Category::Email,
    Category::Calendar,
    Category::Music,
    Category::Videos,
    Category::Photos,
    Category::TextEditor,
    Category::Files,
    Category::Archives,
];

impl Category {
    /// The types of file an app of this kind opens, the one that decides first.
    fn types(self) -> &'static [&'static str] {
        match self {
            Self::Browser => &[
                "x-scheme-handler/http",
                "x-scheme-handler/https",
                "text/html",
                "application/xhtml+xml",
            ],
            Self::Email => &["x-scheme-handler/mailto"],
            Self::Calendar => &["text/calendar"],
            Self::Music => &[
                "audio/mpeg",
                "audio/flac",
                "audio/x-flac",
                "audio/ogg",
                "audio/x-vorbis+ogg",
                "audio/x-opus+ogg",
                "audio/opus",
                "audio/wav",
                "audio/x-wav",
                "audio/mp4",
                "audio/x-m4a",
                "audio/aac",
            ],
            Self::Videos => &[
                "video/mp4",
                "video/x-matroska",
                "video/webm",
                "video/quicktime",
                "video/x-msvideo",
                "video/mpeg",
                "video/ogg",
            ],
            Self::Photos => &[
                "image/jpeg",
                "image/png",
                "image/gif",
                "image/webp",
                "image/avif",
                "image/jxl",
                "image/heif",
                "image/bmp",
                "image/tiff",
            ],
            Self::TextEditor => &["text/plain"],
            Self::Files => &["inode/directory"],
            Self::Archives => &[
                "application/zip",
                "application/x-7z-compressed",
                "application/vnd.rar",
                "application/x-tar",
                "application/x-compressed-tar",
                "application/x-bzip2-compressed-tar",
                "application/x-xz-compressed-tar",
                "application/x-zstd-compressed-tar",
                "application/gzip",
                "application/x-bzip2",
                "application/x-xz",
                "application/zstd",
            ],
        }
    }

    fn apps(self) -> Vec<AppInfo> {
        AppInfo::all_for_type(self.types()[0])
    }

    fn handler(self) -> Option<Handler> {
        let options: Vec<_> = self
            .apps()
            .iter()
            .filter_map(|app| {
                Some(AppChoice {
                    id: app.id()?.into(),
                    label: app.display_name().into(),
                })
            })
            .collect();
        (!options.is_empty()).then(|| Handler {
            category: self,
            current: AppInfo::default_for_type(self.types()[0], false)
                .and_then(|app| app.id())
                .map(Into::into),
            options,
        })
    }
}

#[derive(Serialize, Type)]
struct Handler {
    category: Category,
    current: Option<String>,
    options: Vec<AppChoice>,
}

#[derive(Serialize, Type)]
struct AppChoice {
    id: String,
    label: String,
}

pub fn load(app: &App) {
    let handlers: Vec<_> = CATEGORIES
        .into_iter()
        .filter_map(Category::handler)
        .collect();
    app.send(&DEFAULTS, &handlers);
}

#[command]
fn set_default_app(app: App, category: Category, id: String) -> Result<(), glib::Error> {
    if let Some(chosen) = category
        .apps()
        .into_iter()
        .find(|app| app.id().is_some_and(|other| other == id))
    {
        for kind in category.types() {
            chosen.set_as_default_for_type(kind)?;
        }
    }
    load(&app);
    Ok(())
}

pub fn defaults(app: Builder) -> Builder {
    app.commands(outside(commands![set_default_app]))
        .topics(topics![DEFAULTS])
}
