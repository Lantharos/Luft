use super::{Place, Sender};
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib, prelude::*};
use std::env;

pub(super) fn initial(out: &Sender) -> File {
    let mut properties = false;
    let mut reveal = false;
    let mut targets: Vec<(File, Vec<String>)> = Vec::new();
    for arg in env::args_os().skip(1) {
        if arg == "--properties" {
            properties = true;
            continue;
        }
        if arg == "--reveal" {
            reveal = true;
            continue;
        }
        if arg.as_encoded_bytes().starts_with(b"-") {
            continue;
        }
        let file = File::for_commandline_arg(&arg);
        let show = properties
            || reveal
            || (file.is_native()
                && file.query_file_type(FileQueryInfoFlags::NONE, Cancellable::NONE)
                    == FileType::Regular);
        let folder = if show {
            file.parent().unwrap_or_else(|| file.clone())
        } else {
            file.clone()
        };
        let index = targets
            .iter()
            .position(|(p, _)| p.equal(&folder))
            .unwrap_or_else(|| {
                targets.push((folder, vec![]));
                targets.len() - 1
            });
        if show {
            targets[index].1.push(file.uri().into());
        }
    }
    if targets.is_empty() {
        if let Some(state) = out.restored()
            && let Some(index) = state["active"].as_u64()
            && let Some(uri) = state["tabs"][index as usize]["uri"].as_str()
        {
            return File::for_uri(uri);
        }
        return File::for_path(glib::home_dir());
    }
    let tabs: Vec<_> = targets
        .iter()
        .map(|(folder, uris)| (Place::new(folder, "folder"), uris))
        .collect();
    out.send("rover.launch", &(tabs, properties));
    targets.remove(0).0
}
