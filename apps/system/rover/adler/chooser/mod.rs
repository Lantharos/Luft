use gio::{File, glib, prelude::*};
use luft_i18n::t;
use rover_lib::{ChooserConfig, ChooserMode, ChooserResponse, chooser_confinement, vaults};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use super::{Entry, Place, breadcrumbs, entries, inspect, locations, places, preview};
use crate::{Sender, l10n::L10N};

#[derive(Serialize)]
struct Listing {
    uri: String,
    path: String,
    parent: Option<Place>,
    trail: Vec<Place>,
    writable: bool,
    entries: Vec<Entry>,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Command {
    Visit {
        uri: String,
    },
    Address {
        path: String,
    },
    Pin {
        uri: String,
        filter: Option<u32>,
    },
    Parent,
    Create {
        name: String,
    },
    Accept {
        uris: Vec<String>,
        typed: String,
        completed: String,
        filter: Option<u32>,
    },
    Replace,
}

fn allowed(path: &Path) -> bool {
    chooser_confinement().allows(path) && !vaults::inside_locked(path)
}

fn invalid() -> String {
    t!(L10N, "rover-files-invalid-source")
}

fn writable(path: &Path) -> bool {
    rustix::fs::access(path, rustix::fs::Access::WRITE_OK).is_ok()
}

fn child(path: &Path, name: &str) -> Result<PathBuf, String> {
    let leaf = Path::new(name);
    if leaf.file_name() != Some(leaf.as_os_str()) || name.is_empty() {
        return Err(t!(L10N, "rover-files-invalid-file-name"));
    }
    Ok(path.join(leaf))
}

struct Picker {
    config: ChooserConfig,
    folder: PathBuf,
    recent: Option<HashSet<PathBuf>>,
    pending: Option<ChooserResponse>,
    out: Sender,
    finished: bool,
}

impl Picker {
    fn visit(&mut self, path: PathBuf) -> Result<(), String> {
        let path = path.canonicalize().map_err(|e| e.to_string())?;
        if !allowed(&path) {
            return Err(invalid());
        }
        let folder = File::for_path(&path);
        let entries = self.contents(&folder)?;
        let parent = path
            .parent()
            .filter(|p| allowed(p))
            .map(|p| Place::new(&File::for_path(p), "folder"));
        self.out.send(
            "chooser.folder",
            &Listing {
                uri: folder.uri().into(),
                trail: breadcrumbs(
                    &folder,
                    chooser_confinement().root().map(File::for_path).as_ref(),
                ),
                path: folder.parse_name().into(),
                parent,
                writable: writable(&path),
                entries,
            },
        );
        self.recent = None;
        self.folder = path;
        Ok(())
    }

    fn visit_recent(&mut self) -> Result<(), String> {
        if self.config.root.is_some() {
            return Err(invalid());
        }
        let folder = File::for_uri("recent:///");
        let mut entries = self.contents(&folder)?;
        let mut recent = HashSet::new();
        entries.retain(|entry| {
            File::for_uri(&entry.uri)
                .path()
                .is_some_and(|path| allowed(&path) && recent.insert(path))
        });
        self.recent = Some(recent);
        self.out.send(
            "chooser.folder",
            &Listing {
                uri: folder.uri().into(),
                path: String::new(),
                parent: None,
                trail: breadcrumbs(&folder, None),
                writable: false,
                entries,
            },
        );
        Ok(())
    }

    fn listed(&self, path: &Path) -> bool {
        match &self.recent {
            Some(entries) => entries.contains(path),
            None => path.parent() == Some(&self.folder),
        }
    }

    fn pin(&mut self, path: PathBuf, filter: Option<u32>) -> Result<(), String> {
        if self.config.root.is_some()
            || self.config.directory
            || self.config.mode == ChooserMode::SaveFiles
            || !allowed(&path)
            || vaults::is_locked(&path, false)
        {
            return Err(invalid());
        }
        let (data, _) = locations::load().map_err(|_| invalid())?;
        let path = path.into_os_string().into_string().map_err(|_| invalid())?;
        if !data["sidebar"].as_array().is_some_and(|items| {
            items.iter().any(|item| {
                item["kind"] == "pinned" && item["isDir"] == false && item["path"] == path
            })
        }) {
            return Err(invalid());
        }
        self.submit(
            ChooserResponse {
                paths: vec![path],
                filter,
                accepted: true,
            },
            false,
        )
    }

    fn contents(&self, folder: &File) -> Result<Vec<Entry>, String> {
        let mut items = entries(folder).map_err(|e| e.to_string())?;
        items.retain(|e| {
            !e.locked
                && (self.config.root.is_none()
                    || File::for_uri(&e.uri)
                        .path()
                        .is_some_and(|p| chooser_confinement().allows(&p)))
        });
        Ok(items)
    }

    fn submit(&mut self, response: ChooserResponse, replace: bool) -> Result<(), String> {
        let mut conflicts = vec![];
        if response.paths.is_empty() {
            return Err(invalid());
        }
        for path in &response.paths {
            let path = Path::new(path);
            if !allowed(path) {
                return Err(invalid());
            }
            if self.config.mode == ChooserMode::Open {
                if !path.exists() || path.is_dir() != self.config.directory {
                    return Err(invalid());
                }
            } else {
                let parent = path.parent().ok_or_else(invalid)?;
                if !parent.is_dir() || !writable(parent) || path.is_dir() {
                    return Err(invalid());
                }
                if path.symlink_metadata().is_ok() {
                    conflicts.push(glib::filename_display_basename(path).to_string());
                }
            }
        }
        if !replace && !conflicts.is_empty() {
            self.pending = Some(response);
            self.out.send("chooser.replace", &conflicts);
        } else {
            self.finished = true;
            println!(
                "{}",
                serde_json::to_string(&response).expect("serializable chooser response")
            );
            self.out.send("chooser.finished", &true);
        }
        Ok(())
    }

    fn handle(&mut self, cmd: Command) -> Result<(), String> {
        if !allowed(&self.folder) {
            return Err(invalid());
        }
        if matches!(cmd, Command::Replace) {
            let response = self.pending.take().ok_or_else(invalid)?;
            return self.submit(response, true);
        }
        self.pending = None;
        let local = |uri: &str| File::for_uri(uri).path().ok_or_else(invalid);
        match cmd {
            Command::Visit { uri } if uri == "recent:///" => self.visit_recent(),
            Command::Pin { uri, filter } => self.pin(local(&uri)?, filter),
            Command::Create { .. } | Command::Parent if self.recent.is_some() => Err(invalid()),
            Command::Visit { uri } => self.visit(local(&uri)?),
            Command::Address { path } => {
                let base = File::for_path(&self.folder);
                let destination = locations::location(&base.uri(), path.trim())
                    .path()
                    .ok_or_else(invalid)?;
                self.visit(destination)
            }
            Command::Parent => {
                let path = self
                    .folder
                    .parent()
                    .filter(|p| allowed(p))
                    .ok_or_else(invalid)?;
                let folder = File::for_path(path);
                let mut items = self.contents(&folder)?;
                items.retain(|entry| entry.directory);
                self.out
                    .send("chooser.parent", &(folder.uri().as_str(), items));
                Ok(())
            }
            Command::Create { name } => {
                let path = child(&self.folder, &name)?;
                if !allowed(&path) {
                    return Err(invalid());
                }
                fs::create_dir(&path).map_err(|e| e.to_string())?;
                self.visit(path)
            }
            Command::Accept {
                uris,
                typed,
                completed,
                filter,
            } => {
                let mut selected = uris
                    .iter()
                    .map(|uri| local(uri))
                    .collect::<Result<Vec<_>, _>>()?;
                if selected.iter().any(|path| !self.listed(path)) {
                    return Err(invalid());
                }
                if self.recent.is_some() && selected.is_empty() {
                    return Err(invalid());
                }
                let paths = match self.config.mode {
                    ChooserMode::Open => {
                        if selected.is_empty() && self.config.directory {
                            selected.push(self.folder.clone())
                        }
                        if !self.config.multiple && selected.len() > 1 {
                            return Err(invalid());
                        }
                        selected
                    }
                    ChooserMode::Save => {
                        let base = if self.recent.is_some() {
                            selected[0].parent().ok_or_else(invalid)?
                        } else {
                            &self.folder
                        };
                        let resolve = |name: &str| match name.strip_prefix("~/") {
                            Some(rest) => glib::home_dir().join(rest),
                            None => base.join(name),
                        };
                        let path = resolve(&typed);
                        if allowed(&path) && path.is_dir() {
                            return self.visit(path);
                        }
                        vec![resolve(&completed)]
                    }
                    ChooserMode::SaveFiles => {
                        let target = selected.first().unwrap_or(&self.folder);
                        self.config
                            .files
                            .iter()
                            .map(|name| child(target, name))
                            .collect::<Result<_, _>>()?
                    }
                };
                let paths = paths
                    .into_iter()
                    .map(|p| p.into_os_string().into_string().map_err(|_| invalid()))
                    .collect::<Result<_, _>>()?;
                self.submit(
                    ChooserResponse {
                        paths,
                        filter,
                        accepted: true,
                    },
                    false,
                )
            }
            Command::Replace => unreachable!(),
        }
    }
}

pub fn start(mut config: ChooserConfig, out: Sender) -> impl FnMut(&str, &str) {
    let policy = chooser_confinement();
    config.root = policy
        .root()
        .map(|path| path.to_string_lossy().into_owned());
    let home = policy
        .root()
        .map(Path::to_path_buf)
        .unwrap_or_else(glib::home_dir);
    let folder = config
        .current_folder
        .as_ref()
        .map(PathBuf::from)
        .filter(|p| p.is_absolute() && allowed(p) && p.is_dir())
        .unwrap_or_else(|| home.clone());
    let shortcuts = if config.root.is_some() {
        vec![Place::new(&File::for_path(&home), "folder-documents")]
    } else {
        places()
            .into_iter()
            .filter(|place| place.uri.starts_with("file:"))
            .collect()
    };
    out.send("chooser.config", &(&config, shortcuts));
    let mut picker = Picker {
        config,
        folder: home,
        recent: None,
        pending: None,
        out,
        finished: false,
    };
    if let Err(error) = picker.visit(folder) {
        let _ = picker.visit(picker.folder.clone());
        picker.out.send("chooser.error", &error);
    }
    let mounts = picker
        .config
        .root
        .is_none()
        .then(|| locations::picker_places(&picker.out));
    let mut media = preview::worker(picker.out.clone());
    move |topic, json| {
        if picker.finished {
            return;
        }
        match topic {
            "rover.openWindows" => {
                if let Some(open) = &mounts {
                    open(json);
                }
            }
            "rover.complete" => locations::complete(picker.out.clone(), json),
            "rover.preview" => media(json),
            "rover.inspect" => {
                if let Ok((uri, _, _)) = serde_json::from_str::<(String, bool, bool)>(json)
                    && let Some(path) = File::for_uri(&uri).path()
                    && picker.listed(&path)
                    && allowed(&path)
                    && !vaults::is_locked(&path, path.is_dir())
                {
                    inspect::request(picker.out.clone(), json);
                } else {
                    picker.out.send("chooser.error", &invalid());
                }
            }
            "chooser" => {
                if let Ok(cmd) = serde_json::from_str(json)
                    && let Err(error) = picker.handle(cmd)
                {
                    picker.out.send("chooser.error", &error);
                }
            }
            _ => {}
        }
    }
}
