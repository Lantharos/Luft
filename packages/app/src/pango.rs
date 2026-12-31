pub const INTERFACE: &str = "org.gnome.desktop.interface";
pub const INTERFACE_FONT: &str = "font-name";
pub const MONOSPACE_FONT: &str = "monospace-font-name";

const PANGO_WORDS: &str = concat!(
    "normal roman italic oblique small-caps all-small-caps petite-caps ",
    "all-petite-caps unicase title-caps thin ultra-light ultralight extra-light ",
    "extralight light semi-light semilight demi-light demilight book regular medium ",
    "semi-bold semibold demi-bold demibold bold ultra-bold ultrabold extra-bold ",
    "extrabold heavy black ultra-heavy ultraheavy ultra-condensed ultracondensed ",
    "extra-condensed extracondensed condensed semi-condensed semicondensed ",
    "semi-expanded semiexpanded expanded extra-expanded extraexpanded ultra-expanded ",
    "ultraexpanded not-rotated south upside-down north rotated-left east ",
    "rotated-right west"
);

pub fn is_option(word: &str) -> bool {
    let word = word.to_ascii_lowercase();
    word.starts_with('@')
        || word.starts_with('#')
        || word.trim_end_matches("px").parse::<f64>().is_ok()
        || PANGO_WORDS.split(' ').any(|known| known == word)
}

pub fn family(description: &str) -> String {
    if let Some((families, _)) = description.split_once(',') {
        return families.trim().to_owned();
    }
    let mut words: Vec<&str> = description.split_whitespace().collect();
    while words.len() > 1 && words.last().is_some_and(|word| is_option(word)) {
        words.pop();
    }
    words.join(" ")
}
