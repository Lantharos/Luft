//! Apps note the files they open in the shared list of recent files. An opened
//! file's copy is gone once it's let go, so its entries are taken out too.

use std::fs;
use std::io::Write;
use std::path::Path;

use crate::encryption::files;
use crate::files::uri_path;

const RECENT: &str = "recently-used.xbel";
const START: &str = "<bookmark ";
const END: &str = "</bookmark>";

pub fn forget(folder: &Path) {
    let Some(list) = dirs::data_dir().map(|data| data.join(RECENT)) else {
        return;
    };
    let Ok(text) = fs::read_to_string(&list) else {
        return;
    };
    let inside = format!("href=\"file://{}/", uri_path(folder));
    let mut kept = String::with_capacity(text.len());
    let mut rest = text.as_str();
    while let Some(start) = rest.find(START) {
        let Some(length) = rest[start..].find(END).map(|end| end + END.len()) else {
            break;
        };
        let bookmark = &rest[start..start + length];
        kept.push_str(&rest[..start]);
        if !bookmark.contains(&inside) {
            kept.push_str(bookmark);
        }
        rest = &rest[start + length..];
    }
    kept.push_str(rest);
    if kept.len() == text.len() {
        return;
    }
    let Ok((mut written, temporary)) = files::beside(&list) else {
        return;
    };
    let replaced = written
        .write_all(kept.as_bytes())
        .and_then(|()| written.sync_all())
        .and_then(|()| fs::rename(&temporary, &list));
    if replaced.is_err() {
        let _ = fs::remove_file(&temporary);
    }
}
