//! This computer's language, keyboards and time zone in Windows' terms, so a
//! new Windows machine starts out set up the way Luft is.

use luft_meet::regional::{Keyboard, klid};

/// Time zones as CLDR maps them, one `IANA<tab>Windows` pair per line.
const ZONES: &str = include_str!("data/zones.tsv");

/// Languages Microsoft offers Windows in: how it names them, and their tag.
const LANGUAGES: &[(&str, &str, &str)] = &[
    ("de", "German", "de-DE"),
    ("hr", "Croatian", "hr-HR"),
    ("ar", "Arabic", "ar-SA"),
    ("bg", "Bulgarian", "bg-BG"),
    ("cs", "Czech", "cs-CZ"),
    ("da", "Danish", "da-DK"),
    ("el", "Greek", "el-GR"),
    ("en_US", "English", "en-US"),
    ("en", "English (United Kingdom)", "en-GB"),
    ("es_MX", "Spanish (Mexico)", "es-MX"),
    ("es", "Spanish", "es-ES"),
    ("et", "Estonian", "et-EE"),
    ("fi", "Finnish", "fi-FI"),
    ("fr_CA", "French Canadian", "fr-CA"),
    ("fr", "French", "fr-FR"),
    ("he", "Hebrew", "he-IL"),
    ("hu", "Hungarian", "hu-HU"),
    ("it", "Italian", "it-IT"),
    ("ja", "Japanese", "ja-JP"),
    ("ko", "Korean", "ko-KR"),
    ("lt", "Lithuanian", "lt-LT"),
    ("lv", "Latvian", "lv-LV"),
    ("nb", "Norwegian", "nb-NO"),
    ("nl", "Dutch", "nl-NL"),
    ("pl", "Polish", "pl-PL"),
    ("pt_BR", "Brazilian Portuguese", "pt-BR"),
    ("pt", "Portuguese", "pt-PT"),
    ("ro", "Romanian", "ro-RO"),
    ("ru", "Russian", "ru-RU"),
    ("sk", "Slovak", "sk-SK"),
    ("sl", "Slovenian", "sl-SI"),
    ("sr", "Serbian Latin", "sr-Latn-RS"),
    ("sv", "Swedish", "sv-SE"),
    ("th", "Thai", "th-TH"),
    ("tr", "Turkish", "tr-TR"),
    ("uk", "Ukrainian", "uk-UA"),
    ("zh_CN", "Chinese (Simplified)", "zh-CN"),
    ("zh_TW", "Chinese (Traditional)", "zh-TW"),
];

const FALLBACK_LANGUAGE: (&str, &str) = ("English (United Kingdom)", "en-GB");
const US_LAYOUT: u32 = 0x0409;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Regional {
    /// The language as Microsoft's download names it.
    pub download: &'static str,
    /// Windows' display language, which has to be the disc's.
    pub language: String,
    /// Formats for dates and numbers.
    pub locale: String,
    /// Keyboard layouts as `language:layout` pairs, separated by `;`.
    pub keyboards: String,
    pub time_zone: String,
}

fn posix(variable: &str) -> &str {
    variable.split(['.', '@']).next().unwrap_or_default()
}

/// The Windows language for a POSIX locale such as `de_AT.UTF-8`, falling
/// back to English when Windows doesn't come in it.
fn language(locale: &str) -> (&'static str, &'static str) {
    let name = posix(locale);
    let language = name.split('_').next().unwrap_or_default();
    LANGUAGES
        .iter()
        .find(|(prefix, ..)| *prefix == name)
        .or_else(|| LANGUAGES.iter().find(|(prefix, ..)| *prefix == language))
        .map_or(FALLBACK_LANGUAGE, |(_, download, tag)| (*download, *tag))
}

fn locale(locale: &str, fallback: &str) -> String {
    let script = if locale.contains("@latin") {
        "-Latn"
    } else {
        ""
    };
    match posix(locale).split_once('_') {
        Some((language, region)) if !language.is_empty() => format!("{language}{script}-{region}"),
        _ => fallback.to_owned(),
    }
}

/// Keyboards as GNOME keeps them, such as `[('xkb', 'al'), ('xkb', 'us')]`.
fn keyboards(sources: &str) -> String {
    let mut ids: Vec<u32> = sources
        .split("('xkb', '")
        .skip(1)
        .filter_map(|source| {
            let id = source.split('\'').next()?;
            let (layout, variant) = id.split_once('+').unwrap_or((id, ""));
            klid(&Keyboard {
                layout: layout.to_owned(),
                variant: variant.to_owned(),
            })
        })
        .collect();
    ids.dedup();
    if ids.is_empty() {
        ids.push(US_LAYOUT);
    }
    ids.iter()
        .map(|id| format!("{:04x}:{id:08x}", id & 0xffff))
        .collect::<Vec<_>>()
        .join(";")
}

fn time_zone(iana: &str) -> String {
    ZONES
        .lines()
        .find_map(|line| line.strip_prefix(iana)?.strip_prefix('\t'))
        .unwrap_or("UTC")
        .to_owned()
}

fn environment(names: &[&str]) -> String {
    names
        .iter()
        .find_map(|name| std::env::var(name).ok().filter(|value| !value.is_empty()))
        .unwrap_or_default()
}

async fn gnome_keyboards() -> String {
    tokio::process::Command::new("gsettings")
        .args(["get", "org.gnome.desktop.input-sources", "sources"])
        .output()
        .await
        .map(|output| String::from_utf8_lossy(&output.stdout).into_owned())
        .unwrap_or_default()
}

fn host_zone() -> String {
    std::fs::read_link("/etc/localtime")
        .ok()
        .and_then(|link| {
            let link = link.to_string_lossy().into_owned();
            Some(link.split_once("zoneinfo/")?.1.to_owned())
        })
        .unwrap_or_default()
}

fn settle(messages: &str, formats: &str, sources: &str, zone: &str) -> Regional {
    let (download, language) = language(messages);
    Regional {
        download,
        language: language.to_owned(),
        locale: locale(formats, language),
        keyboards: keyboards(sources),
        time_zone: time_zone(zone),
    }
}

pub async fn host() -> Regional {
    settle(
        &environment(&["LC_ALL", "LC_MESSAGES", "LANG"]),
        &environment(&["LC_ALL", "LC_TIME", "LANG"]),
        &gnome_keyboards().await,
        &host_zone(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn albanian_with_two_keyboards_in_tirana() {
        let regional = settle(
            "sq_AL.UTF-8",
            "sq_AL.UTF-8",
            "[('xkb', 'al'), ('xkb', 'us')]",
            "Europe/Tirane",
        );
        assert_eq!(regional.download, "English (United Kingdom)");
        assert_eq!(regional.language, "en-GB");
        assert_eq!(regional.locale, "sq-AL");
        assert_eq!(regional.keyboards, "041c:0000041c;0409:00000409");
        assert_eq!(regional.time_zone, "Central Europe Standard Time");
    }

    #[test]
    fn languages_with_a_regional_edition_get_it() {
        assert_eq!(language("de_AT.UTF-8"), ("German", "de-DE"));
        assert_eq!(language("pt_BR.UTF-8"), ("Brazilian Portuguese", "pt-BR"));
        assert_eq!(language("en_US.UTF-8"), ("English", "en-US"));
        assert_eq!(locale("sr_RS.UTF-8@latin", "en-GB"), "sr-Latn-RS");
        assert_eq!(locale("C.UTF-8", "en-US"), "en-US");
    }

    #[test]
    fn unknown_keyboards_and_zones_fall_back() {
        assert_eq!(keyboards("@as []"), "0409:00000409");
        assert_eq!(keyboards("[('xkb', 'de+nodeadkeys')]"), "0409:00000409");
        assert_eq!(time_zone("Mars/Olympus"), "UTC");
    }
}
