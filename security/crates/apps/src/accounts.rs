use std::fs;

const GROUPS: &str = "/etc/group";
const PEOPLE: &str = "/etc/passwd";
const ADMINISTRATORS: &str = "wheel";

/// The accounts in the administrators' group, who run anything, read from the account files
/// themselves so a slow name service never holds the list up.
pub fn administrators() -> Vec<u32> {
    let groups = fs::read_to_string(GROUPS).unwrap_or_default();
    let people = fs::read_to_string(PEOPLE).unwrap_or_default();
    members(&groups, &people)
}

/// The number of each account named that exists.
pub fn uids<'a>(names: impl IntoIterator<Item = &'a str>) -> Vec<u32> {
    let people = fs::read_to_string(PEOPLE).unwrap_or_default();
    names
        .into_iter()
        .filter_map(|name| uid_in(&people, name))
        .collect()
}

fn uid_in(people: &str, name: &str) -> Option<u32> {
    people.lines().find_map(|line| {
        let mut fields = line.split(':');
        (fields.next()? == name).then(|| fields.nth(1)?.parse().ok())?
    })
}

fn members(groups: &str, people: &str) -> Vec<u32> {
    let Some((gid, names)) = groups.lines().find_map(|line| {
        let mut fields = line.split(':');
        (fields.next()? == ADMINISTRATORS).then(|| {
            let gid = fields.nth(1).unwrap_or_default();
            let names: Vec<&str> = fields.next().unwrap_or_default().split(',').collect();
            (gid, names)
        })
    }) else {
        return Vec::new();
    };
    people
        .lines()
        .filter_map(|line| {
            let fields: Vec<&str> = line.split(':').collect();
            let (name, uid, group) = (fields.first()?, fields.get(2)?, fields.get(3)?);
            (names.contains(name) || *group == gid).then(|| uid.parse().ok())?
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn members_and_those_whose_own_group_it_is_count() {
        let groups = "root:x:0:\nwheel:x:10:ada,bo\nusers:x:100:pat\n";
        let people = "root:x:0:0::/root:/bin/bash\nada:x:1000:1000::/home/ada:/bin/bash\npat:x:1001:1001::/home/pat:/bin/bash\nops:x:1002:10::/home/ops:/bin/bash\n";
        assert_eq!(members(groups, people), [1000, 1002]);
        assert_eq!(uid_in(people, "pat"), Some(1001));
        assert_eq!(uid_in(people, "kiosk"), None);
    }
}
