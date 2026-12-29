use std::fs;

use luft_policy::Policy;
use serde::Deserialize;
use sushi::ask::menu::{Choice, MenuFile};
use sushi::ask::{self, question::Kind, question::QuestionFile};

const ACCOUNTS: &str = "/etc/passwd";
const LOGIN_SCREEN: &str = "/var/lib/luft-greeter/config.json";
const PEOPLE: std::ops::Range<u32> = 1000..65534;
const TITLE: &str = "Who's signing in?";
const USER: &str = "user:";
const OTHER: &str = "other";
const RESTART: &str = "restart";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct LoginScreen {
    show_users: bool,
    hidden_users: Vec<String>,
}

impl Default for LoginScreen {
    fn default() -> Self {
        Self {
            show_users: true,
            hidden_users: Vec::new(),
        }
    }
}

impl LoginScreen {
    fn load() -> Self {
        fs::read(LOGIN_SCREEN)
            .ok()
            .and_then(|config| serde_json::from_slice(&config).ok())
            .unwrap_or_default()
    }
}

struct Person {
    user: String,
    name: String,
}

impl Person {
    fn parse(line: &str) -> Option<Self> {
        let fields: Vec<&str> = line.split(':').collect();
        let [user, _, uid, _, about, _, shell] = fields[..] else {
            return None;
        };
        let signs_in = !shell.ends_with("/nologin") && !shell.ends_with("/false");
        if !signs_in || !PEOPLE.contains(&uid.parse().ok()?) {
            return None;
        }
        let name = about.split(',').next().unwrap_or_default();
        Some(Self {
            user: user.to_owned(),
            name: if name.is_empty() { user } else { name }.to_owned(),
        })
    }
}

pub enum Chosen {
    User(String),
    Restart,
}

/// Who the login screen would list.
pub struct People {
    listed: Vec<Person>,
    others: bool,
}

impl People {
    pub fn here() -> Self {
        let screen = LoginScreen::load();
        let policy = Policy::load();
        let kiosk = policy.kiosk.account.as_deref();
        let mut listed: Vec<Person> = fs::read_to_string(ACCOUNTS)
            .unwrap_or_default()
            .lines()
            .filter_map(Person::parse)
            .filter(|person| screen.show_users && !screen.hidden_users.contains(&person.user))
            .filter(|person| kiosk != Some(person.user.as_str()))
            .collect();
        listed.sort_by_key(|person| person.name.to_lowercase());
        Self {
            others: !screen.show_users || !screen.hidden_users.is_empty() || listed.is_empty(),
            listed,
        }
    }

    /// The one person there is to ask, when nobody else could be meant.
    pub fn only(&self) -> Option<String> {
        match &self.listed[..] {
            [person] if !self.others => Some(person.user.clone()),
            _ => None,
        }
    }

    pub fn name<'a>(&'a self, user: &'a str) -> &'a str {
        self.listed
            .iter()
            .find(|person| person.user == user)
            .map_or(user, |person| &person.name)
    }

    pub fn choose(&self, reason: Option<&str>) -> Option<Chosen> {
        loop {
            let chosen = ask::choose(&self.menu(reason))?;
            if let Some(user) = chosen.strip_prefix(USER) {
                return Some(Chosen::User(user.to_owned()));
            }
            if chosen == RESTART {
                return Some(Chosen::Restart);
            }
            let typed = ask::answer(&QuestionFile {
                kind: Kind::Name,
                title: TITLE.to_owned(),
                placeholder: "Account name".to_owned(),
                rejected: None,
            });
            if let Some(user) = typed {
                return Some(Chosen::User(user.text().trim().to_owned()));
            }
        }
    }

    fn menu(&self, reason: Option<&str>) -> MenuFile {
        let choice = |id: &str, label: &str| Choice {
            id: id.to_owned(),
            label: label.to_owned(),
        };
        let mut choices: Vec<Choice> = self
            .listed
            .iter()
            .map(|person| choice(&format!("{USER}{}", person.user), &person.name))
            .collect();
        if self.others {
            let label = if self.listed.is_empty() {
                "Type an account name"
            } else {
                "Someone else"
            };
            choices.push(choice(OTHER, label));
        }
        choices.push(choice(RESTART, "Restart"));
        MenuFile {
            title: TITLE.to_owned(),
            reason: reason.map(str::to_owned),
            choices,
            details: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Person;

    #[test]
    fn only_people_who_sign_in_are_listed() {
        let person = Person::parse("ada:x:1000:1000:Ada Lovelace,,,:/home/ada:/bin/bash");
        assert_eq!(
            person.map(|person| person.name).as_deref(),
            Some("Ada Lovelace")
        );
        let unnamed = Person::parse("mara:x:1001:1001::/home/mara:/usr/bin/fish");
        assert_eq!(unnamed.map(|person| person.name).as_deref(), Some("mara"));
        assert!(Person::parse("cups:x:209:209:Printing:/:/usr/bin/nologin").is_none());
        assert!(Person::parse("builds:x:1002:1002::/:/usr/bin/nologin").is_none());
        assert!(Person::parse("nobody:x:65534:65534::/:/bin/bash").is_none());
    }
}
