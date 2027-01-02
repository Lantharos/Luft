use hayro::hayro_syntax::Pdf;
use hayro::hayro_syntax::object::{
    Array, Dict, MaybeRef, Name, Object, ObjectIdentifier, String as Text,
};
use hayro::hayro_syntax::page::Page;
use hayro::kurbo::{Point, Rect};
use serde::Serialize;
use specta::Type;

use super::text::upright;

/// How deep the names of a document are looked through.
const DEEPEST: u8 = 12;

/// Somewhere on a page that leads elsewhere.
#[derive(Serialize, Type)]
pub struct Link {
    /// Its left, top, right and bottom.
    area: [f32; 4],
    to: Target,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    Address(String),
    /// Another page, counted from 0.
    Page(u32),
}

/// Everything on a page that leads elsewhere.
pub fn on(pdf: &Pdf, page: &Page<'_>) -> Vec<Link> {
    let Some(notes) = page.raw().get::<Array<'_>>("Annots") else {
        return Vec::new();
    };
    notes
        .iter::<Dict<'_>>()
        .filter(|note| {
            note.get::<Name<'_>>("Subtype")
                .is_some_and(|kind| kind.as_str() == "Link")
        })
        .filter_map(|note| {
            let corners: Vec<f32> = note.get::<Array<'_>>("Rect")?.iter::<f32>().collect();
            let &[x0, y0, x1, y1] = corners.as_slice() else {
                return None;
            };
            let area = upright(page).transform_rect_bbox(Rect::from_points(
                Point::new(x0.into(), y0.into()),
                Point::new(x1.into(), y1.into()),
            ));
            Some(Link {
                area: [area.x0, area.y0, area.x1, area.y1].map(|side| side as f32),
                to: target(pdf, &note)?,
            })
        })
        .collect()
}

fn target(pdf: &Pdf, note: &Dict<'_>) -> Option<Target> {
    let Some(action) = note.get::<Dict<'_>>("A") else {
        return place(pdf, note.get::<Object<'_>>("Dest")?);
    };
    match action.get::<Name<'_>>("S")?.as_str() {
        "URI" => {
            let address = action.get::<Text<'_>>("URI")?;
            let address = String::from_utf8_lossy(address.as_bytes()).into_owned();
            ["http://", "https://", "mailto:"]
                .iter()
                .any(|scheme| address.to_lowercase().starts_with(scheme))
                .then_some(Target::Address(address))
        }
        "GoTo" => place(pdf, action.get::<Object<'_>>("D")?),
        _ => None,
    }
}

/// The page something points at, by itself or by a name.
fn place(pdf: &Pdf, destination: Object<'_>) -> Option<Target> {
    let name = match destination {
        Object::Array(place) => return page(pdf, &place),
        Object::Dict(place) => return page(pdf, &place.get::<Array<'_>>("D")?),
        Object::String(name) => name.as_bytes().to_vec(),
        Object::Name(name) => name.as_ref().to_vec(),
        _ => return None,
    };
    let catalog = pdf.xref().get::<Dict<'_>>(pdf.xref().root_id())?;
    let listed = catalog
        .get::<Dict<'_>>("Dests")
        .and_then(|places| places.get::<Object<'_>>(&name));
    let named = || {
        named(
            &catalog.get::<Dict<'_>>("Names")?.get("Dests")?,
            &name,
            DEEPEST,
        )
    };
    match listed.or_else(named)? {
        Object::Array(place) => page(pdf, &place),
        Object::Dict(place) => page(pdf, &place.get::<Array<'_>>("D")?),
        _ => None,
    }
}

fn named<'a>(names: &Dict<'a>, name: &[u8], deeper: u8) -> Option<Object<'a>> {
    if let Some(limits) = names.get::<Array<'_>>("Limits") {
        let limits: Vec<Text<'_>> = limits.iter().collect();
        if let [first, last] = limits.as_slice()
            && (name < first.as_bytes() || name > last.as_bytes())
        {
            return None;
        }
    }
    if let Some(pairs) = names.get::<Array<'_>>("Names") {
        let mut pairs = pairs.flex_iter();
        while let Some(known) = pairs.next::<Text<'_>>() {
            let place = pairs.next::<Object<'_>>()?;
            if known.as_bytes() == name {
                return Some(place);
            }
        }
    }
    let deeper = deeper.checked_sub(1)?;
    names
        .get::<Array<'_>>("Kids")?
        .iter::<Dict<'_>>()
        .find_map(|names| named(&names, name, deeper))
}

fn page(pdf: &Pdf, place: &Array<'_>) -> Option<Target> {
    let index = match place.raw_iter().next()? {
        MaybeRef::Ref(page) => {
            let id = ObjectIdentifier::from(page);
            pdf.pages()
                .iter()
                .position(|page| page.raw().obj_id() == Some(id))?
        }
        MaybeRef::NotRef(page) => usize::try_from(page.into_i32()?).ok()?,
    };
    (index < pdf.pages().len()).then_some(Target::Page(index as u32))
}
