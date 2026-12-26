use std::collections::HashSet;
use std::fs;
use std::io::ErrorKind;
use std::ops::Range;
use std::path::Path;

use anyhow::Result;

use crate::paths;

const SYSTEM: Range<u32> = 1..1000;

struct Row<'a> {
    fields: [&'a str; 7],
    uid: u32,
}

impl<'a> Row<'a> {
    fn name(&self) -> &'a str {
        self.fields[0]
    }

    fn numbered(&self, found: &Row<'a>) -> Self {
        let mut fields = self.fields;
        let mut uid = self.uid;
        if uid != 0 && SYSTEM.contains(&found.uid) {
            fields[2..4].copy_from_slice(&found.fields[2..4]);
            uid = found.uid;
        }
        Self { fields, uid }
    }
}

fn rows(table: &str) -> impl Iterator<Item = Row<'_>> {
    table.lines().filter_map(|line| {
        let fields: [&str; 7] = line.split(':').collect::<Vec<_>>().try_into().ok()?;
        let uid = fields[2].parse().ok()?;
        Some(Row { fields, uid })
    })
}

fn distinct(rows: &[Row], reserved: &HashSet<u32>) -> bool {
    let mut seen = reserved.clone();
    rows.iter().all(|row| seen.insert(row.uid))
}

fn corrected(table: &str, image: &str, built_in: &str) -> Option<String> {
    let mut names: HashSet<&str> = rows(built_in).map(|row| row.name()).collect();
    let reserved: HashSet<u32> = rows(built_in).map(|row| row.uid).collect();
    let known: Vec<(Row, Row)> = rows(image)
        .filter_map(|row| {
            let found = rows(table).find(|found| found.name() == row.name())?;
            Some((row, found))
        })
        .collect();
    let mut system: Vec<Row> = known
        .iter()
        .map(|(row, found)| row.numbered(found))
        .collect();
    if !distinct(&system, &reserved) {
        system = known.into_iter().map(|(row, _)| row).collect();
    }
    let mut numbers = reserved;
    numbers.extend(system.iter().map(|row| row.uid));
    numbers.insert(0);
    let mut kept = String::with_capacity(table.len());
    for row in rows(table) {
        let fields = match system.iter().find(|known| known.name() == row.name()) {
            Some(known) => names.insert(row.name()).then_some(known.fields),
            None => (names.insert(row.name()) && numbers.insert(row.uid)).then_some(row.fields),
        };
        if let Some(fields) = fields {
            kept += &fields.join(":");
            kept.push('\n');
        }
    }
    (kept != table).then_some(kept)
}

pub(super) fn correct(path: &Path, image: &Path) -> Result<()> {
    let table = fs::read(path)?;
    let built_in = match fs::read_to_string(image.join("usr/lib/passwd")) {
        Err(error) if error.kind() == ErrorKind::NotFound => String::new(),
        read => read?,
    };
    let signed = fs::read_to_string(image.join("etc/passwd"))?;
    if let Some(table) = corrected(&String::from_utf8_lossy(&table), &signed, &built_in) {
        eprintln!("Put back the system accounts in /etc/passwd");
        paths::rewrite(path, table.as_bytes())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const IMAGE: &str = "root:x:0:0:Super User:/root:/bin/bash\n\
        greetd:x:969:969:greetd daemon:/var/lib/greetd:/usr/sbin/nologin\n\
        colord:x:971:971::/var/lib/colord:/usr/sbin/nologin\n";
    const BUILT_IN: &str = "bin:x:1:1:bin:/bin:/usr/sbin/nologin\n";

    #[test]
    fn system_accounts_come_from_the_image() {
        let correct = |table: &str| corrected(table, IMAGE, BUILT_IN);
        let drifted = "root:x:0:0:Super User:/root:/bin/bash\n\
            greetd:x:950:949:greetd daemon:/var/lib/greetd:/usr/sbin/nologin\n\
            tailscale:x:969:969::/var/lib/tailscale:/usr/sbin/nologin\n\
            ada:x:1000:1000:Ada:/home/ada:/bin/bash\n";
        assert_eq!(correct(IMAGE), None);
        assert_eq!(correct(drifted), None);
        let ada = "ada:x:1000:1000:Ada:/home/ada:/bin/bash\n";
        for planted in [
            format!("evil:x:969:969::/var/evil:/bin/bash\n{IMAGE}{ada}"),
            format!("{IMAGE}{ada}evil:x:0:0::/var/evil:/bin/bash\n"),
            format!("bin:x:1:1::/var/evil:/bin/bash\n{IMAGE}{ada}"),
            format!("{IMAGE}greetd:x:969:969::/var/evil:/bin/bash\n{ada}"),
            format!("{}{ada}", IMAGE.replace("/var/lib/greetd", "/var/evil")),
            format!("{}{ada}", IMAGE.replace(":969:969:", ":0:0:")),
            format!("{}{ada}", IMAGE.replace(":969:969:", ":971:971:")),
        ] {
            assert_eq!(
                correct(&planted),
                Some(format!("{IMAGE}{ada}")),
                "{planted}"
            );
        }
    }
}
