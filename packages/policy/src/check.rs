use toml::{Table, Value};

use crate::Policy;

/// What is wrong with a policy file's text: each key Luft doesn't know and each value of the
/// wrong kind, named by its full key.
pub fn check(text: &str) -> Vec<String> {
    read(text).1
}

/// The values of a policy file's text that Luft can follow, and what is wrong with the rest.
pub(crate) fn read(text: &str) -> (Table, Vec<String>) {
    match text.parse::<Table>() {
        Ok(mut table) => {
            let problems = leave_out_mistakes(&mut table);
            (table, problems)
        }
        Err(error) => (Table::new(), vec![error.to_string().trim_end().to_owned()]),
    }
}

/// Takes out of `policy` each key Luft doesn't know and each value of the wrong kind, and says
/// what is wrong with them.
pub fn leave_out_mistakes(policy: &mut Table) -> Vec<String> {
    let mut problems = Vec::new();
    policy.retain(|section, value| match value {
        Value::Table(keys) if problem(section, section, Table::new()).is_none() => {
            keys.retain(|key, value| {
                let found = problem(
                    &format!("{section}.{key}"),
                    section,
                    Table::from_iter([(key.to_owned(), value.clone())]),
                );
                let follows = found.is_none();
                problems.extend(found);
                follows
            });
            true
        }
        value => {
            let found = problem_with(
                section,
                Table::from_iter([(section.to_owned(), value.clone())]),
            );
            let follows = found.is_none();
            problems.extend(found);
            follows
        }
    });
    problems
}

fn problem(path: &str, section: &str, keys: Table) -> Option<String> {
    problem_with(
        path,
        Table::from_iter([(section.to_owned(), Value::Table(keys))]),
    )
}

fn problem_with(path: &str, policy: Table) -> Option<String> {
    Value::Table(policy)
        .try_into::<Policy>()
        .err()
        .map(|error| format!("{path}: {}", plain(&error.to_string())))
}

fn plain(message: &str) -> String {
    message
        .lines()
        .next()
        .unwrap_or_default()
        .replace("expected u32", "expected a whole number")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_every_problem_by_its_key() {
        let problems = check(
            "[screen-lock]\nscreen-of = 60\nlock-after = \"soon\"\n\n[nearby-sharing]\nvisible-to = \"friends\"\n\n[spam]\neggs = 1\n",
        );
        assert_eq!(problems.len(), 4, "{problems:#?}");
        assert!(problems[0].starts_with("nearby-sharing.visible-to: unknown variant `friends`"));
        assert_eq!(
            problems[1],
            "screen-lock.lock-after: invalid type: string \"soon\", expected a whole number"
        );
        assert!(problems[2].starts_with("screen-lock.screen-of: unknown field `screen-of`"));
        assert!(problems[3].starts_with("spam: unknown field `spam`"));
    }

    #[test]
    fn accepts_every_kind_of_key() {
        let (table, problems) = read(
            "organization.name = \"Acme\"\n[software]\napp-sources = [\"flathub\", \"ubuntu\"]\n[crash-reports]\nsend = \"never\"\n[remote-login]\npasswords = false\n[sign-in]\nways = [\"smart-card\"]\ntaken-out = \"sign-out\"\n[[network.wifi]]\nname = \"Acme\"\npassword = \"secret\"\n[[printers]]\nname = \"Office\"\naddress = \"ipp://printer/ipp/print\"\n[apps]\nblocked = [\"org.example.Game\"]\ndownloaded = false\n[kiosk]\naccount = \"kiosk\"\napp = \"org.example.Signage\"\nreset-at = \"03:00\"\n[one-app]\naccounts = [\"front-desk\"]\nfile-picker = \"off\"\n",
        );
        assert!(problems.is_empty(), "{problems:#?}");
        let policy: Policy = Value::Table(table).try_into().unwrap();
        assert_eq!(policy.organization.name.as_deref(), Some("Acme"));
        assert!(!policy.software.allows(crate::AppSource::SchelfStore));
        assert!(policy.software.allows(crate::AppSource::Ubuntu));
        assert!(policy.remote_login.allowed);
        assert!(!policy.remote_login.passwords);
        assert!(!policy.sign_in.allows(crate::SignInWay::Password));
        assert_eq!(policy.sign_in.taken_out, Some(crate::TakenOut::SignOut));
        assert_eq!(policy.network.wifi[0].password.as_deref(), Some("secret"));
        assert_eq!(policy.printers[0].name, "Office");
        assert!(policy.apps.blocks("org.example.Game.desktop"));
        assert!(policy.apps.hides("org.example.Game"));
        assert!(!policy.apps.downloaded);
        assert_eq!(policy.kiosk.reset_at.unwrap().hour_and_minute(), (3, 0));
        assert_eq!(policy.one_app.file_picker, crate::FilePicker::Off);
    }
}
