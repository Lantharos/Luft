use std::cell::RefCell;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use adler::{App, Font, State, command};
use magpie_lib::font::{self, FontFile, FontStatus, Role};

/// The faces the interface writes in, by the names it gave them.
#[derive(Default)]
pub struct Faces(RefCell<HashMap<String, Face>>);

struct Face {
    path: PathBuf,
    index: u32,
    data: Arc<Vec<u8>>,
}

/// Reads what a font file says about its faces.
#[command]
pub async fn read_font(path: PathBuf) -> Result<FontFile, String> {
    adler::blocking(move || font::info(&path)).await
}

/// Lets the interface write in a face, as the font family with this name, with the axes of a variable
/// font set to these values.
#[command]
pub async fn show_face(
    app: App,
    faces: State<Faces>,
    name: String,
    path: PathBuf,
    index: u32,
    axes: Vec<(String, f32)>,
) -> Result<(), String> {
    let known = faces
        .0
        .borrow()
        .get(&name)
        .filter(|face| face.path == path && face.index == index)
        .map(|face| face.data.clone());
    let data = match known {
        Some(data) => data,
        None => {
            let file = path.clone();
            let data = adler::blocking(move || font::face(&file, index)).await?;
            Arc::new(data)
        }
    };
    let font = axes
        .into_iter()
        .fold(Font::new(data.clone()), |font, (tag, value)| {
            font.axis(tag, value)
        });
    app.font(name.clone(), Some(font));
    faces
        .0
        .borrow_mut()
        .insert(name, Face { path, index, data });
    Ok(())
}

/// Takes a face back that [`show_face`] brought.
#[command]
pub fn hide_face(app: App, faces: State<Faces>, name: String) {
    if faces.0.borrow_mut().remove(&name).is_some() {
        app.font(name, None);
    }
}

/// Whether a font is installed.
#[command]
pub async fn font_status(path: PathBuf) -> Result<FontStatus, String> {
    adler::blocking(move || font::status(&path)).await
}

#[command]
pub async fn install_font(path: PathBuf) -> Result<FontStatus, String> {
    adler::blocking(move || font::install(&path)).await
}

/// Moves the person's own copies of a font to the trash.
#[command]
pub async fn remove_font(path: PathBuf) -> Result<FontStatus, String> {
    adler::blocking(move || font::remove(&path)).await
}

/// Has the desktop write in a font, which is installed first when it isn't.
#[command]
pub async fn use_font(path: PathBuf, role: Role) -> Result<FontStatus, String> {
    adler::blocking(move || font::use_as(&path, role)).await
}
