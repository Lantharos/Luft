use super::{Source, failed, name, render, unreadable};
use crate::apps::rover::L10N;
use lopdf::{Document, Object, ObjectId, dictionary, text_string};
use luft_app::portal::print::Layout;
use luft_i18n::t;
use std::fs::File;
use std::io::Seek;

fn inherit(doc: &mut Document, page: ObjectId, root: ObjectId) -> lopdf::Result<()> {
    let mut leaf = doc.get_dictionary(page)?.clone();
    let mut node = doc.get_dictionary(page)?;
    for _ in 0..64 {
        let Ok(parent) = node.get(b"Parent") else {
            break;
        };
        node = doc.get_dictionary(parent.as_reference()?)?;
        for key in ["MediaBox", "CropBox", "Rotate", "Resources"] {
            if !leaf.has(key.as_bytes())
                && let Ok(value) = node.get(key.as_bytes())
            {
                leaf.set(key, value.clone());
            }
        }
    }
    leaf.set("Parent", root);
    doc.objects.insert(page, Object::Dictionary(leaf));
    Ok(())
}

pub(super) fn assemble(sources: &[Source], layout: Option<&Layout>) -> Result<File, String> {
    let pages = layout.map(|l| l.pages.as_slice()).unwrap_or_default();
    let mut result = Document::with_version("1.7");
    let root = result.new_object_id();
    let mut kids = Vec::<Object>::new();
    let mut index = 0;
    for group in sources.chunk_by(|a, b| !a.is_pdf() && !b.is_pdf()) {
        let part = match &group[0] {
            Source::Pdf(path) => File::open(path).map_err(|_| unreadable(path))?,
            _ => render::sheets(group, layout.expect("the dialog chose the paper"))?,
        };
        if group.len() == sources.len() && pages.is_empty() {
            return Ok(part);
        }
        let mut doc = Document::load_from(part).map_err(|_| unreadable(group[0].path()))?;
        doc.renumber_objects_with(result.max_id + 1);
        for page in doc.page_iter().collect::<Vec<_>>() {
            if pages.is_empty() || pages.iter().any(|range| range.contains(&index)) {
                inherit(&mut doc, page, root).map_err(failed)?;
                kids.push(page.into());
            }
            index += 1;
        }
        result.max_id = doc.max_id;
        result.objects.append(&mut doc.objects);
    }
    if kids.is_empty() {
        return Err(t!(L10N, "rover-print-pages-error"));
    }
    result.objects.insert(
        root,
        dictionary! { "Type" => "Pages", "Count" => kids.len() as i64, "Kids" => kids }.into(),
    );
    let catalog = result.add_object(dictionary! { "Type" => "Catalog", "Pages" => root });
    let info = result.add_object(dictionary! { "Title" => text_string(&name(sources[0].path())) });
    result.trailer.set("Root", catalog);
    result.trailer.set("Info", info);
    result.prune_objects();
    let mut file = tempfile::tempfile().map_err(failed)?;
    result.save_to(&mut file).map_err(failed)?;
    file.rewind().map_err(failed)?;
    Ok(file)
}
