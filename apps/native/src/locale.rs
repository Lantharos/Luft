use luft_i18n::{Localizer, PSEUDO_LOCALE, SOURCE_LOCALE, localizer, negotiate, requested};

static UI: Localizer = localizer!("../../packages/web/ui/locales", ["ui"]);
static KONTUR: Localizer = localizer!("../../../kontur/locales", ["kontur"]);

pub struct App<'a> {
    pub slug: &'static str,
    pub title: String,
    pub catalogs: &'a [&'static Localizer],
}

#[derive(serde::Serialize)]
pub struct Messages {
    language: &'static str,
    formats: String,
    source: String,
}

impl App<'_> {
    pub(crate) fn messages(&self) -> Messages {
        let language = negotiate(&requested());
        let translation = (!matches!(language, SOURCE_LOCALE | PSEUDO_LOCALE)).then_some(language);
        let mut source = String::new();
        for tag in std::iter::once(SOURCE_LOCALE).chain(translation) {
            for catalog in [&UI, &KONTUR]
                .into_iter()
                .chain(self.catalogs.iter().copied())
            {
                source.push_str(catalog.source(tag));
            }
        }
        Messages {
            language,
            formats: luft_i18n::formats(),
            source,
        }
    }
}

pub(crate) fn follow_system() {
    for category in [libc::LC_CTYPE, libc::LC_COLLATE] {
        unsafe { libc::setlocale(category, c"".as_ptr()) };
    }
}
