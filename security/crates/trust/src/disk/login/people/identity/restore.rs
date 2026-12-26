use std::collections::{HashMap, HashSet};

use super::databases::Databases;

const NOBODY: u32 = 65534;

pub(super) struct Row<'a> {
    pub(super) fields: Vec<&'a str>,
}

pub(super) fn rows(text: &str, fields: usize) -> impl Iterator<Item = Row<'_>> {
    text.lines()
        .map(|line| Row {
            fields: line.split(':').collect(),
        })
        .filter(move |row| row.fields.len() == fields && row.id().is_some())
}

pub(super) fn passwords(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.lines().filter_map(|line| line.split_once(':'))
}

fn personal(id: Option<u32>) -> bool {
    id.is_some_and(|id| id == 0 || (id >= 1000 && id != NOBODY))
}

fn locked(password: &str) -> bool {
    password.starts_with(['!', '*'])
}

fn text(lines: Vec<String>) -> String {
    lines.into_iter().map(|line| line + "\n").collect()
}

impl<'a> Row<'a> {
    pub(super) fn name(&self) -> &'a str {
        self.fields[0]
    }

    pub(super) fn id(&self) -> Option<u32> {
        self.fields.get(2)?.parse().ok()
    }

    pub(super) fn members(&self) -> impl Iterator<Item = &'a str> + use<'a> {
        self.fields[3].split(',').filter(|name| !name.is_empty())
    }

    fn with(&self, field: usize, value: &str) -> String {
        let mut fields = self.fields.clone();
        fields[field] = value;
        fields.join(":")
    }
}

/// What the account databases were when they were last saved, against what's in `/etc` after a
/// start. Root, everyone's own account, what groups they are in and the policy come from the saved copy;
/// system accounts and groups, which services add on their own, from `/etc`.
pub(super) struct Restore<'a> {
    pub(super) saved: &'a Databases,
    pub(super) current: &'a Databases,
    /// Someone whose account is being registered right now.
    pub(super) arriving: Option<&'a str>,
    /// Someone whose account was never finished.
    pub(super) abandoned: Option<&'a str>,
}

impl Restore<'_> {
    pub(super) fn databases(&self) -> Databases {
        let arriving = |name: &str| self.arriving == Some(name);
        let saved: Vec<Row> = rows(&self.saved.passwd, 7)
            .filter(|row| self.abandoned != Some(row.name()) && !arriving(row.name()))
            .collect();
        let known: HashMap<&str, &Row> = saved.iter().map(|row| (row.name(), row)).collect();
        let people: HashSet<&str> = saved
            .iter()
            .filter(|row| personal(row.id()))
            .map(Row::name)
            .collect();
        let mut kept = HashSet::new();
        let mut gone = HashSet::new();
        let mut passwd = Vec::new();
        for row in rows(&self.current.passwd, 7) {
            let name = row.name();
            let line = match known.get(name) {
                Some(known)
                    if personal(known.id())
                        || personal(row.id())
                        || known.fields[2..4] == row.fields[2..4] =>
                {
                    known.fields.join(":")
                }
                None if personal(row.id()) && !arriving(name) => {
                    gone.insert(name);
                    continue;
                }
                _ => row.with(1, "x"),
            };
            if kept.insert(name) {
                passwd.push(line);
            }
        }
        for row in &saved {
            if personal(row.id()) && kept.insert(row.name()) {
                passwd.push(row.fields.join(":"));
            }
        }
        Databases {
            passwd: text(passwd),
            shadow: text(self.shadow(&people, &gone)),
            group: text(self.group(&people, &gone)),
            policy: self.saved.policy.clone(),
        }
    }

    fn shadow(&self, people: &HashSet<&str>, gone: &HashSet<&str>) -> Vec<String> {
        let known: HashMap<&str, &str> = passwords(&self.saved.shadow).collect();
        let mut kept = HashSet::new();
        let mut shadow = Vec::new();
        for (name, rest) in passwords(&self.current.shadow) {
            if gone.contains(name) || !kept.insert(name) {
                continue;
            }
            let own = !people.contains(name) && (locked(rest) || self.arriving == Some(name));
            shadow.push(match known.get(name) {
                _ if own => format!("{name}:{rest}"),
                Some(known) => format!("{name}:{known}"),
                None => format!("{name}:!{rest}"),
            });
        }
        for (name, rest) in passwords(&self.saved.shadow) {
            if people.contains(name) && kept.insert(name) {
                shadow.push(format!("{name}:{rest}"));
            }
        }
        shadow
    }

    fn group(&self, people: &HashSet<&str>, gone: &HashSet<&str>) -> Vec<String> {
        let known: HashMap<&str, Row> = rows(&self.saved.group, 4)
            .filter(|row| self.abandoned != Some(row.name()))
            .map(|row| (row.name(), row))
            .collect();
        let mut names = HashSet::new();
        let mut ids = HashSet::new();
        let mut group = Vec::new();
        for row in rows(&self.current.group, 4) {
            let name = row.name();
            let known = known.get(name);
            let private = personal(row.id()) || known.is_some_and(|known| personal(known.id()));
            let line = if private && self.arriving != Some(name) {
                let Some(known) = known else { continue };
                known.fields.join(":")
            } else {
                let listed: Vec<&str> = known
                    .filter(|known| known.id() == row.id())
                    .into_iter()
                    .flat_map(Row::members)
                    .filter(|member| people.contains(member))
                    .collect();
                let mut members: Vec<&str> = row
                    .members()
                    .filter(|member| {
                        !gone.contains(member)
                            && (!people.contains(member) || listed.contains(member))
                    })
                    .collect();
                for member in listed {
                    if !members.contains(&member) {
                        members.push(member);
                    }
                }
                row.with(3, &members.join(","))
            };
            if names.insert(name) {
                ids.insert(row.id());
                group.push(line);
            }
        }
        for row in rows(&self.saved.group, 4) {
            if !known.contains_key(row.name()) || names.contains(row.name()) {
                continue;
            }
            let members: Vec<&str> = row
                .members()
                .filter(|member| people.contains(member))
                .collect();
            if personal(row.id()) || (!members.is_empty() && ids.insert(row.id())) {
                group.push(row.with(3, &members.join(",")));
            }
        }
        group
    }
}

#[cfg(test)]
mod tests {
    use super::super::policy::PolicyFiles;
    use super::*;

    fn databases(passwd: &str, shadow: &str, group: &str) -> Databases {
        let [passwd, shadow, group] = [passwd, shadow, group]
            .map(|lines| text(lines.split_whitespace().map(str::to_owned).collect()));
        Databases {
            passwd,
            shadow,
            group,
            policy: PolicyFiles::default(),
        }
    }

    fn computer() -> Databases {
        databases(
            "root:x:0:0::/root:/bin/bash greetd:x:980:980::/:/usr/sbin/nologin \
             ada:x:1000:1000:Ada:/var/home/ada:/bin/fish",
            "root:!:20000:::::: greetd:!*:20000:::::: ada:*:20000:0:99999:7:::",
            "root:x:0: wheel:x:10:ada docker:x:970:ada greetd:x:980: ada:x:1000:",
        )
    }

    fn restore(current: &Databases, arriving: Option<&str>, abandoned: Option<&str>) -> Databases {
        Restore {
            saved: &computer(),
            current,
            arriving,
            abandoned,
        }
        .databases()
    }

    #[test]
    fn undoes_what_gives_someone_else_access() {
        let current = databases(
            "root:x:0:0::/root:/bin/bash greetd::1000:980::/:/bin/bash \
             toor:x:0:0::/root:/bin/bash ada:x:1000:1000:Ada:/var/home/ada:/tmp/shell \
             eve:x:1000:1000::/tmp:/bin/bash",
            "root:$y$hash:20000:::::: greetd:$y$hash:20000:::::: toor::20000:::::: \
             ada:$y$hash:20000:0:99999:7::: eve::20000::::::",
            "root:x:0: wheel:x:10:ada,eve docker:x:970: greetd:x:980:ada ada:x:1000:eve \
             eve:x:1001:",
        );
        assert_eq!(restore(&current, None, None), computer());
    }

    #[test]
    fn brings_people_back_and_keeps_what_services_added() {
        let current = databases(
            "root:x:0:0::/root:/bin/bash greetd:x:980:980::/:/usr/sbin/nologin \
             printer:x:969:969::/:/usr/sbin/nologin",
            "root:!:20000:::::: greetd:!*:20000:::::: printer:!*:20001::::::",
            "root:x:0: wheel:x:10: greetd:x:980: printer:x:969:greetd",
        );
        let expected = databases(
            "root:x:0:0::/root:/bin/bash greetd:x:980:980::/:/usr/sbin/nologin \
             printer:x:969:969::/:/usr/sbin/nologin ada:x:1000:1000:Ada:/var/home/ada:/bin/fish",
            "root:!:20000:::::: greetd:!*:20000:::::: printer:!*:20001:::::: \
             ada:*:20000:0:99999:7:::",
            "root:x:0: wheel:x:10:ada greetd:x:980: printer:x:969:greetd docker:x:970:ada \
             ada:x:1000:",
        );
        assert_eq!(restore(&current, None, None), expected);
        assert_eq!(restore(&computer(), None, None), computer());
    }

    #[test]
    fn keeps_only_accounts_that_can_still_be_finished() {
        let mut current = computer();
        current.passwd += "bob:x:1001:1001::/var/home/bob:/bin/bash\n";
        current.shadow += "bob:*:20001:0:99999:7:::\n";
        current.group += "bob:x:1001:\n";
        assert_eq!(restore(&current, Some("bob"), None), current);
        assert_eq!(restore(&current, None, Some("bob")), computer());
        let both = Restore {
            saved: &current,
            current: &current,
            arriving: None,
            abandoned: Some("bob"),
        };
        assert_eq!(both.databases(), computer());
    }
}
