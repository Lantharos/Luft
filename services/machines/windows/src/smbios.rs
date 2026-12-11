//! The token the machines service proves itself with, which QEMU puts among
//! the machine's SMBIOS OEM strings.

use luft_machines::guest::SMBIOS_TOKEN;

const HEADER: usize = 8;
const OEM_STRINGS: u8 = 11;
const END_OF_TABLE: u8 = 127;

/// The strings of every OEM strings structure in a raw SMBIOS table as
/// Windows hands it out: eight bytes about the table, then its structures.
fn oem_strings(raw: &[u8]) -> Vec<&[u8]> {
    let mut found = Vec::new();
    let mut rest = raw.get(HEADER..).unwrap_or_default();
    while rest.len() >= 4 {
        let kind = rest[0];
        let length = usize::from(rest[1]).max(4);
        let Some(strings) = rest.get(length..) else {
            break;
        };
        let end = strings
            .windows(2)
            .position(|pair| pair == [0, 0])
            .map_or(strings.len(), |end| end + 2);
        if kind == OEM_STRINGS {
            found.extend(
                strings[..end]
                    .split(|byte| *byte == 0)
                    .filter(|string| !string.is_empty()),
            );
        }
        if kind == END_OF_TABLE {
            break;
        }
        rest = &strings[end..];
    }
    found
}

pub fn token(raw: &[u8]) -> Option<String> {
    oem_strings(raw).into_iter().find_map(|string| {
        let token = std::str::from_utf8(string)
            .ok()?
            .strip_prefix(SMBIOS_TOKEN)?;
        (!token.is_empty()).then(|| token.to_owned())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn structure(kind: u8, formatted: &[u8], strings: &[&str]) -> Vec<u8> {
        let mut bytes = vec![kind, 4 + formatted.len() as u8, 0, 0];
        bytes.extend(formatted);
        for string in strings {
            bytes.extend(string.as_bytes());
            bytes.push(0);
        }
        if strings.is_empty() {
            bytes.push(0);
        }
        bytes.push(0);
        bytes
    }

    #[test]
    fn the_token_is_found_among_other_structures_and_strings() {
        let mut raw = vec![0, 3, 0, 0, 0, 0, 0, 0];
        raw.extend(structure(1, &[1, 2, 3, 4], &["QEMU", "Standard PC"]));
        raw.extend(structure(
            11,
            &[2],
            &["vendor:thing", "com.lantharos.machines.token:abc123"],
        ));
        raw.extend(structure(127, &[], &[]));
        assert_eq!(token(&raw).as_deref(), Some("abc123"));
    }

    #[test]
    fn a_table_without_the_token_has_none() {
        let mut raw = vec![0, 3, 0, 0, 0, 0, 0, 0];
        raw.extend(structure(11, &[1], &["vendor:thing"]));
        assert_eq!(token(&raw), None);
        assert_eq!(token(&raw[..10]), None);
    }
}
