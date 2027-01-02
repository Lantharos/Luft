use std::cell::{Ref, RefCell};
use std::fs;
use std::path::{Path, PathBuf};

use adler::App;
use gio::{File, glib};
use luft_i18n::t;
use rover_lib::{ChooserConfig, ChooserMode, ChooserResponse, vaults};

use super::folder::{Open, Recent};
use super::{allowed, invalid, local, writable};
use crate::apps::rover::L10N;
use crate::apps::rover::backend::folder::Folders;
use crate::apps::rover::backend::locations::settings::Settings;
use crate::apps::rover::backend::locations::sidebar;

/// The choice being made.
pub struct Picker {
    app: App,
    config: ChooserConfig,
    folder: RefCell<PathBuf>,
    /// Set while files used lately are shown instead of a folder.
    recent: RefCell<Option<Recent>>,
    /// What was picked, until it is clear whether it may write over files.
    pending: RefCell<Option<ChooserResponse>>,
}

fn child(folder: &Path, name: &str) -> Result<PathBuf, String> {
    let leaf = Path::new(name);
    if leaf.file_name() != Some(leaf.as_os_str()) || name.is_empty() {
        return Err(t!(L10N, "rover-files-invalid-file-name"));
    }
    Ok(folder.join(leaf))
}

fn text(path: PathBuf) -> Result<String, String> {
    path.into_os_string().into_string().map_err(|_| invalid())
}

impl Picker {
    pub fn new(app: App, config: ChooserConfig) -> Self {
        Self {
            app,
            config,
            folder: RefCell::default(),
            recent: RefCell::default(),
            pending: RefCell::default(),
        }
    }

    pub fn folder(&self) -> Ref<'_, PathBuf> {
        self.folder.borrow()
    }

    /// Starts over with something else than what was picked last.
    pub fn begin(&self) -> Result<(), String> {
        self.pending.take();
        if allowed(&self.folder()) {
            Ok(())
        } else {
            Err(invalid())
        }
    }

    pub fn visit(&self, path: &Path) -> Result<(), String> {
        let path = path.canonicalize().map_err(|error| error.to_string())?;
        if !allowed(&path) {
            return Err(invalid());
        }
        fs::read_dir(&path).map_err(|error| error.to_string())?;
        let folder = File::for_path(&path);
        let host = Open::folder(self.app.clone(), &folder, &path);
        self.app.state::<Folders>().open(folder, host);
        self.recent.take();
        self.folder.replace(path);
        Ok(())
    }

    pub fn visit_recent(&self) -> Result<(), String> {
        if self.config.root.is_some() {
            return Err(invalid());
        }
        let folder = File::for_uri("recent:///");
        let recent = Recent::default();
        let host = Open::recent(self.app.clone(), &folder, recent.clone());
        self.app.state::<Folders>().open(folder, host);
        self.recent.replace(Some(recent));
        Ok(())
    }

    /// Whether a file is among the ones shown.
    pub fn listed(&self, path: &Path) -> bool {
        match &*self.recent.borrow() {
            Some(recent) => recent.borrow().contains(path),
            None => path.parent() == Some(&*self.folder()),
        }
    }

    pub fn create(&self, name: &str) -> Result<(), String> {
        if self.recent.borrow().is_some() {
            return Err(invalid());
        }
        let path = child(&self.folder(), name)?;
        if !allowed(&path) {
            return Err(invalid());
        }
        fs::create_dir(&path).map_err(|error| error.to_string())?;
        self.visit(&path)
    }

    pub fn pick(
        &self,
        uris: &[String],
        typed: &str,
        completed: &str,
        filter: Option<u32>,
    ) -> Result<Vec<String>, String> {
        let mut selected = uris
            .iter()
            .map(|uri| local(uri))
            .collect::<Result<Vec<_>, _>>()?;
        let recent = self.recent.borrow().is_some();
        if selected.iter().any(|path| !self.listed(path)) || (recent && selected.is_empty()) {
            return Err(invalid());
        }
        let paths = match self.config.mode {
            ChooserMode::Open => {
                if selected.is_empty() && self.config.directory {
                    selected.push(self.folder().clone());
                }
                if !self.config.multiple && selected.len() > 1 {
                    return Err(invalid());
                }
                selected
            }
            ChooserMode::Save => {
                let base = if recent {
                    selected[0].parent().ok_or_else(invalid)?.to_owned()
                } else {
                    self.folder().clone()
                };
                let resolve = |name: &str| match name.strip_prefix("~/") {
                    Some(rest) => glib::home_dir().join(rest),
                    None => base.join(name),
                };
                let path = resolve(typed);
                if allowed(&path) && path.is_dir() {
                    self.visit(&path)?;
                    return Ok(Vec::new());
                }
                vec![resolve(completed)]
            }
            ChooserMode::SaveFiles => {
                let folder = self.folder();
                let target = selected.first().unwrap_or(&folder);
                self.config
                    .files
                    .iter()
                    .map(|name| child(target, name))
                    .collect::<Result<_, _>>()?
            }
        };
        self.offer(paths, filter)
    }

    /// Settles on files, unless that writes over some. Gives the names of those.
    fn offer(&self, paths: Vec<PathBuf>, filter: Option<u32>) -> Result<Vec<String>, String> {
        let taken = self.taken(&paths)?;
        let response = ChooserResponse {
            paths: paths.into_iter().map(text).collect::<Result<_, _>>()?,
            filter,
            accepted: true,
        };
        if taken.is_empty() {
            self.finish(&response);
        } else {
            self.pending.replace(Some(response));
        }
        Ok(taken)
    }

    /// The names of files that would be written over, once all of them may be picked.
    fn taken(&self, paths: &[PathBuf]) -> Result<Vec<String>, String> {
        if paths.is_empty() || paths.iter().any(|path| !allowed(path)) {
            return Err(invalid());
        }
        if self.config.mode == ChooserMode::Open {
            let fits = |path: &PathBuf| path.exists() && path.is_dir() == self.config.directory;
            return if paths.iter().all(fits) {
                Ok(Vec::new())
            } else {
                Err(invalid())
            };
        }
        let mut taken = Vec::new();
        for path in paths {
            let parent = path.parent().ok_or_else(invalid)?;
            if !parent.is_dir() || !writable(parent) || path.is_dir() {
                return Err(invalid());
            }
            if path.symlink_metadata().is_ok() {
                taken.push(glib::filename_display_basename(path).to_string());
            }
        }
        Ok(taken)
    }

    pub fn pick_pinned(
        &self,
        settings: &Settings,
        path: PathBuf,
        filter: Option<u32>,
    ) -> Result<Vec<String>, String> {
        if self.config.root.is_some()
            || self.config.directory
            || self.config.mode == ChooserMode::SaveFiles
            || !allowed(&path)
            || vaults::is_locked(&path, false)
        {
            return Err(invalid());
        }
        if !path
            .to_str()
            .is_some_and(|path| sidebar::has_file(&settings.read(), path))
        {
            return Err(invalid());
        }
        self.offer(vec![path], filter)
    }

    pub fn replace(&self) -> Result<(), String> {
        let response = self.pending.take().ok_or_else(invalid)?;
        let paths: Vec<_> = response.paths.iter().map(PathBuf::from).collect();
        self.taken(&paths)?;
        self.finish(&response);
        Ok(())
    }

    /// Tells the app that asked, and closes the window.
    fn finish(&self, response: &ChooserResponse) {
        println!(
            "{}",
            serde_json::to_string(response).expect("serializable chooser response")
        );
        self.app.quit();
    }
}
