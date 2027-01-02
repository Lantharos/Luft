use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::path::PathBuf;
use std::rc::Rc;

use adler::{App, Channel, Image, State, Type, command};
use magpie_lib::document::{Document, Line, Link, Match, Region};
use serde::{Deserialize, Serialize};

/// The documents that are open, by the numbers the interface gave them.
#[derive(Default)]
pub struct Documents {
    open: RefCell<HashMap<u32, Rc<Document>>>,
    /// How often something was searched for, which ends the search before.
    searches: Cell<u32>,
}

impl Documents {
    fn get(&self, id: u32) -> Option<Rc<Document>> {
        self.open.borrow().get(&id).cloned()
    }
}

/// Opens a PDF under a number until [`close_document`], and says how wide and tall its pages are.
#[command]
pub async fn open_document(
    documents: State<Documents>,
    id: u32,
    path: PathBuf,
) -> Result<Vec<(f32, f32)>, String> {
    let (document, pages) = adler::blocking(move || {
        let document = Document::open(&path)?;
        let pages = document.pages();
        Ok::<_, String>((document, pages))
    })
    .await?;
    documents.open.borrow_mut().insert(id, Rc::new(document));
    Ok(pages)
}

#[command]
pub fn close_document(documents: State<Documents>, id: u32) {
    documents.open.borrow_mut().remove(&id);
}

/// A part of a page, in pixels at the scale it is drawn at.
#[derive(Deserialize, Type)]
pub struct Cut {
    x: f64,
    y: f64,
    width: u16,
    height: u16,
}

/// Draws a part of a page in the image `frame:<name>`, and says whether it did.
#[command]
pub async fn draw_page(
    app: App,
    documents: State<Documents>,
    id: u32,
    page: u32,
    name: String,
    scale: f64,
    cut: Cut,
) -> Result<bool, String> {
    let Some(document) = documents.get(id) else {
        return Ok(false);
    };
    let region = Region {
        x: cut.x,
        y: cut.y,
        width: cut.width,
        height: cut.height,
    };
    let Some(pixels) = document.draw(page as usize, scale, region).await else {
        return Ok(false);
    };
    let open = documents.get(id).is_some();
    if open {
        let image = Image::from_premultiplied(pixels.width, pixels.height, pixels.rgba);
        app.frame(name, Some(image));
    }
    Ok(open)
}

/// Lets go of what [`draw_page`] drew.
#[command]
pub fn forget_pages(app: App, names: Vec<String>) {
    for name in names {
        app.frame(name, None);
    }
}

/// What a page says and where it leads, measured from its top left corner.
#[derive(Default, Serialize, Type)]
pub struct Contents {
    lines: Vec<Line>,
    links: Vec<Link>,
}

#[command]
pub async fn read_page(
    documents: State<Documents>,
    id: u32,
    page: u32,
) -> Result<Contents, String> {
    let Some(document) = documents.get(id) else {
        return Ok(Contents::default());
    };
    Ok(Contents {
        lines: document.text(page as usize).await,
        links: document.links(page as usize).await,
    })
}

/// Where words are, page by page from the start.
#[command]
pub async fn find_in_document(
    documents: State<Documents>,
    id: u32,
    words: String,
    pages: u32,
    found: Channel<(u32, Vec<Match>)>,
) -> Result<(), String> {
    let asked = documents.searches.get() + 1;
    documents.searches.set(asked);
    for page in 0..pages {
        let Some(document) = documents.get(id) else {
            break;
        };
        let matches = document.find(page as usize, &words).await;
        if documents.searches.get() != asked {
            break;
        }
        if !matches.is_empty() {
            found.send((page, matches));
        }
    }
    Ok(())
}
