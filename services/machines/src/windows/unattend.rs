//! The answer file Windows Setup finds on the install disc: everything it
//! would ask, answered, so Windows installs itself to a signed-in desktop.

use super::regional::Regional;

const TEMPLATE: &str = include_str!("data/autounattend.xml");
const LONGEST_USER: usize = 20;
const LONGEST_COMPUTER: usize = 15;

pub struct Answers<'a> {
    pub regional: &'a Regional,
    pub user: &'a str,
    pub display_name: &'a str,
    pub password: &'a str,
    pub computer: &'a str,
}

fn escaped(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

/// A Windows account name for a Luft one: at most twenty characters, none
/// of those Windows refuses.
pub fn user_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .filter(|character| !"\"/\\[]:;|=,+*?<>@".contains(*character) && !character.is_control())
        .take(LONGEST_USER)
        .collect();
    let cleaned = cleaned.trim_end_matches(['.', ' ']).to_owned();
    if cleaned.is_empty() {
        "Luft".to_owned()
    } else {
        cleaned
    }
}

/// A computer name for a machine's: letters, digits and hyphens, at most fifteen.
pub fn computer_name(name: &str) -> String {
    let mut cleaned = String::new();
    for character in name.chars() {
        if character.is_ascii_alphanumeric() {
            cleaned.push(character);
        } else if !cleaned.ends_with('-') {
            cleaned.push('-');
        }
    }
    let cleaned: String = cleaned
        .trim_matches('-')
        .chars()
        .take(LONGEST_COMPUTER)
        .collect();
    let cleaned = cleaned.trim_end_matches('-');
    if cleaned.is_empty() || cleaned.chars().all(|character| character.is_ascii_digit()) {
        "Luft".to_owned()
    } else {
        cleaned.to_owned()
    }
}

pub fn answer_file(answers: &Answers) -> String {
    let regional = answers.regional;
    [
        ("{language}", regional.language.as_str()),
        ("{locale}", regional.locale.as_str()),
        ("{keyboards}", regional.keyboards.as_str()),
        ("{time_zone}", regional.time_zone.as_str()),
        ("{user}", answers.user),
        ("{display_name}", answers.display_name),
        ("{password}", answers.password),
        ("{computer}", answers.computer),
    ]
    .iter()
    .fold(TEMPLATE.to_owned(), |text, (field, value)| {
        text.replace(field, &escaped(value))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_answer_file_is_valid_xml_with_every_field_filled() {
        let regional = Regional {
            download: "English",
            language: "en-US".to_owned(),
            locale: "sq-AL".to_owned(),
            keyboards: "041c:0000041c;0409:00000409".to_owned(),
            time_zone: "Central Europe Standard Time".to_owned(),
        };
        let file = answer_file(&Answers {
            regional: &regional,
            user: "kristof",
            display_name: "Kristof <&> Imeri",
            password: "pa\"ss",
            computer: "Windows-11",
        });
        assert!(!file.contains('{'));
        let document = roxmltree::Document::parse(&file).unwrap();
        let text = |name: &str| {
            document
                .descendants()
                .find(|node| node.has_tag_name(name))
                .and_then(|node| node.text())
        };
        assert_eq!(text("DisplayName"), Some("Kristof <&> Imeri"));
        assert_eq!(text("InputLocale"), Some("041c:0000041c;0409:00000409"));
        assert_eq!(text("TimeZone"), Some("Central Europe Standard Time"));
    }

    #[test]
    fn names_windows_refuses_are_cleaned() {
        assert_eq!(user_name("kristof"), "kristof");
        assert_eq!(user_name("a/b:c"), "abc");
        assert_eq!(user_name("..."), "Luft");
        assert_eq!(computer_name("Windows 11"), "Windows-11");
        assert_eq!(
            computer_name("Windows 11 for testing things"),
            "Windows-11-for"
        );
        assert_eq!(computer_name("1234"), "Luft");
    }
}
