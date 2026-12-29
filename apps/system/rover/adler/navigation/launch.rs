use super::{Place, Sender};
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib, prelude::*};
use std::env;

pub fn arguments() -> Vec<String> {
    env::args_os()
        .skip(1)
        .map(|arg| {
            if arg.as_encoded_bytes().starts_with(b"-") {
                arg.to_string_lossy().into_owned()
            } else {
                File::for_commandline_arg(arg).uri().into()
            }
        })
        .collect()
}

pub fn activate(out: &Sender, args: Vec<String>) {
    targets(out, args, "rover.activate");
}

pub(super) fn initial(out: &Sender, args: Vec<String>) -> File {
    if let Some(folder) = targets(out, args, "rover.launch") {
        return folder;
    }
    if let Some(state) = out.restored()
        && let Some(index) = state["active"].as_u64()
        && let Some(uri) = state["tabs"][index as usize]["uri"].as_str()
    {
        return File::for_uri(uri);
    }
    File::for_path(glib::home_dir())
}

fn targets(out: &Sender, args: Vec<String>, topic: &'static str) -> Option<File> {
    let mut mode = "open";
    let mut targets: Vec<(File, Vec<String>)> = Vec::new();
    for arg in args {
        if arg == "--properties" {
            mode = "properties";
            continue;
        }
        if arg == "--reveal" {
            if mode != "properties" {
                mode = "reveal";
            }
            continue;
        }
        if arg.starts_with('-') {
            continue;
        }
        let file = File::for_uri(&arg);
        let show = mode != "open"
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
    let first = targets.first()?.0.clone();
    let tabs: Vec<_> = targets
        .iter()
        .map(|(folder, uris)| (Place::new(folder, "folder"), uris))
        .collect();
    out.send(topic, &(tabs, mode));
    Some(first)
}
