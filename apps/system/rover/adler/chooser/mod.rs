use gio::{File, glib, prelude::*};
use luft_i18n::t;
use rover_lib::{ChooserConfig, ChooserMode, ChooserResponse, chooser_confinement, vaults};
use serde::Deserialize;
use serde_json::json;
use std::{
    fs,
    path::{Path, PathBuf},
};

mod folder;
use folder::{Beside, Open, Recent};

use super::folder::{Live, Neighbours};
use super::{Place, inspect, locations, places, preview};
use crate::{Sender, apps::rover::L10N};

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
    recent: Option<Recent>,
    open: Option<Live>,
    beside: Neighbours,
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
        fs::read_dir(&path).map_err(|e| e.to_string())?;
        let folder = File::for_path(&path);
        self.recent = None;
        self.open = Some(Live::open(
            folder.clone(),
            Open::folder(self.out.clone(), &folder, &path),
        ));
        self.folder = path;
        Ok(())
    }

    fn visit_recent(&mut self) -> Result<(), String> {
        if self.config.root.is_some() {
            return Err(invalid());
        }
        let folder = File::for_uri("recent:///");
        let recent = Recent::default();
        self.open = Some(Live::open(
            folder.clone(),
            Open::recent(self.out.clone(), &folder, recent.clone()),
        ));
        self.recent = Some(recent);
        Ok(())
    }

    fn listed(&self, path: &Path) -> bool {
        match &self.recent {
            Some(recent) => recent.borrow().contains(path),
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
            Command::Create { .. } if self.recent.is_some() => Err(invalid()),
            Command::Visit { uri } => self.visit(local(&uri)?),
            Command::Address { path } => {
                let base = File::for_path(&self.folder);
                let destination = locations::location(&base.uri(), path.trim())
                    .path()
                    .ok_or_else(invalid)?;
                self.visit(destination)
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
        open: None,
        beside: Neighbours::default(),
        pending: None,
        out,
        finished: false,
    };
    if let Err(error) = picker.visit(folder) {
        let _ = picker.visit(picker.folder.clone());
        picker.out.send("chooser.error", &error);
    }
    let mut settings = if picker.config.root.is_none() {
        Some(locations::picker_places(picker.out.clone()))
    } else {
        locations::layout(&picker.out, &json!({}));
        None
    };
    let mut media = preview::worker(picker.out.clone());
    move |topic, json| {
        if picker.finished {
            return;
        }
        match topic {
            "folder.refresh" => {
                if let Some(open) = &picker.open {
                    open.refresh();
                }
                picker.beside.refresh();
            }
            "folder.beside" => {
                if let Ok(mut uris) = serde_json::from_str::<Vec<String>>(json) {
                    uris.retain(|uri| File::for_uri(uri).path().is_some_and(|path| allowed(&path)));
                    let out = &picker.out;
                    picker.beside.keep(uris, || Beside(out.clone()));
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
            _ => {
                if let Some(settings) = &mut settings {
                    settings(topic, json);
                }
            }
        }
    }
}
