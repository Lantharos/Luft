use luft_i18n::t;

use super::Details;
use crate::l10n::L10N;

const BOX_HEADER: usize = 8;
const VERSIONED: usize = 4;
const LONG_NUMBERS: u8 = 0x44;
const LONG_BASE: u8 = 0x40;
const EXIF_STARTS_AT_ONCE: [u8; 4] = [0; 4];

/// One box of the file: its name and everything in it.
type Part<'a> = (&'a [u8], &'a [u8]);

fn number(data: &[u8], at: usize, length: usize) -> Option<usize> {
    let bytes = data.get(at..at.checked_add(length)?)?;
    Some(
        bytes
            .iter()
            .fold(0, |value, byte| value << 8 | usize::from(*byte)),
    )
}

fn parts(mut data: &[u8]) -> Option<Vec<Part<'_>>> {
    let mut parts = Vec::new();
    while !data.is_empty() {
        let part = data.get(..number(data, 0, 4)?)?;
        parts.push((part.get(4..BOX_HEADER)?, &part[BOX_HEADER..]));
        data = &data[part.len()..];
    }
    Some(parts)
}

fn put(out: &mut Vec<u8>, name: &[u8], data: &[u8]) {
    out.extend_from_slice(&((data.len() + BOX_HEADER) as u32).to_be_bytes());
    out.extend_from_slice(name);
    out.extend_from_slice(data);
}

fn find<'a>(parts: &[Part<'a>], name: &[u8; 4]) -> Option<&'a [u8]> {
    parts
        .iter()
        .find(|(other, _)| other == name)
        .map(|(_, data)| *data)
}

fn short(value: usize) -> [u8; 2] {
    (value as u16).to_be_bytes()
}

struct Item {
    id: usize,
    kind: &'static [u8],
    data: Vec<u8>,
}

fn items(details: &Details, first: usize) -> Vec<Item> {
    let exif = details.exif.as_ref().map(|exif| {
        (
            &b"Exif\0"[..],
            [&EXIF_STARTS_AT_ONCE, exif.as_slice()].concat(),
        )
    });
    let xmp = details.xmp.as_ref().map(|xmp| {
        (
            &b"mime\0application/rdf+xml\0"[..],
            xmp.clone().into_bytes(),
        )
    });
    [exif, xmp]
        .into_iter()
        .flatten()
        .enumerate()
        .map(|(index, (kind, data))| Item {
            id: first + index,
            kind,
            data,
        })
        .collect()
}

/// The list of what's in the file, with `items` added.
fn listed(iinf: &[u8], items: &[Item]) -> Option<Vec<u8>> {
    let mut out = iinf.to_vec();
    let count = number(iinf, VERSIONED, 2)? + items.len();
    out[VERSIONED..VERSIONED + 2].copy_from_slice(&short(count));
    for item in items {
        let mut entry = vec![2, 0, 0, 0];
        entry.extend(short(item.id));
        entry.extend(short(0));
        entry.extend(item.kind);
        put(&mut out, b"infe", &entry);
    }
    Some(out)
}

/// Where everything in the file is, once what was there has moved by `moved`
/// bytes and `items` are at its end from `end` on.
fn located(iloc: &[u8], items: &[Item], moved: usize, mut end: usize) -> Option<Vec<u8>> {
    let version = *iloc.first()?;
    let (0 | 1, LONG_NUMBERS, 0 | LONG_BASE) = (version, *iloc.get(4)?, *iloc.get(5)?) else {
        return None;
    };
    let method = usize::from(version) * 2;
    let base = usize::from(iloc[5] >> 4);
    let mut out = iloc.to_vec();
    let mut move_at = |at: usize| {
        let start = number(iloc, at, 4)?;
        out[at..at + 4].copy_from_slice(&((start + moved) as u32).to_be_bytes());
        Some(())
    };
    let mut at = VERSIONED + 4;
    for _ in 0..number(iloc, VERSIONED + 2, 2)? {
        let in_file = method == 0 || number(iloc, at + 2, method)? == 0;
        at += 4 + method;
        if in_file && base > 0 {
            move_at(at)?;
        }
        at += base;
        let extents = number(iloc, at, 2)?;
        at += 2;
        for _ in 0..extents {
            if in_file && base == 0 {
                move_at(at)?;
            }
            at += 8;
        }
    }
    let count = number(iloc, VERSIONED + 2, 2)? + items.len();
    out[VERSIONED + 2..VERSIONED + 4].copy_from_slice(&short(count));
    for item in items {
        out.extend(short(item.id));
        out.resize(out.len() + method + 2 + base, 0);
        out.extend(short(1));
        out.extend((end as u32).to_be_bytes());
        out.extend((item.data.len() as u32).to_be_bytes());
        end += item.data.len();
    }
    Some(out)
}

/// What describes what, with `items` describing the picture.
fn related(iref: Option<&[u8]>, items: &[Item], picture: usize) -> Vec<u8> {
    let mut out = iref.unwrap_or(&[0; VERSIONED]).to_vec();
    for item in items {
        let entry = [short(item.id), short(1), short(picture)].concat();
        put(&mut out, b"cdsc", &entry);
    }
    out
}

fn described(avif: &[u8], details: &Details) -> Option<Vec<u8>> {
    let file = parts(avif)?;
    let meta = find(&file, b"meta")?;
    let inside = parts(meta.get(VERSIONED..)?)?;
    let iinf = find(&inside, b"iinf").filter(|iinf| iinf[..VERSIONED] == [0; VERSIONED])?;
    let picture = number(find(&inside, b"pitm")?, VERSIONED, 2)?;
    let taken = parts(iinf.get(VERSIONED + 2..)?)?
        .iter()
        .map(|(_, entry)| number(entry, VERSIONED, 2))
        .collect::<Option<Vec<_>>>()?;
    let items = items(details, taken.into_iter().max()? + 1);

    let rebuilt = |moved: usize| {
        let end = avif.len() + moved + BOX_HEADER;
        let mut out = meta[..VERSIONED].to_vec();
        for &(name, data) in &inside {
            match name {
                b"iinf" => put(&mut out, name, &listed(data, &items)?),
                b"iloc" => put(&mut out, name, &located(data, &items, moved, end)?),
                b"iref" => {}
                _ => put(&mut out, name, data),
            }
        }
        put(
            &mut out,
            b"iref",
            &related(find(&inside, b"iref"), &items, picture),
        );
        Some(out)
    };
    let meta_now = rebuilt(rebuilt(0)?.len() - meta.len())?;
    let mut out = Vec::with_capacity(avif.len() + meta_now.len());
    for (name, data) in file {
        put(
            &mut out,
            name,
            if name == b"meta" { &meta_now } else { data },
        );
    }
    let data: Vec<&[u8]> = items.iter().map(|item| item.data.as_slice()).collect();
    put(&mut out, b"mdat", &data.concat());
    Some(out)
}

/// Adds `details` to an AVIF picture that has none.
pub fn describe(avif: &[u8], details: &Details) -> Result<Vec<u8>, String> {
    described(avif, details).ok_or_else(|| t!(L10N, "easel-error-details"))
}
