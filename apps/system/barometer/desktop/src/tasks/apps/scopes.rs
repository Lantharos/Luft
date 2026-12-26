use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use super::desktop::{AppInfo, Apps, Unit, is_desktop_app};
use super::windows::Windowed;
use crate::tasks::process::{Stat, read_cgroup};

const ANCESTORS: usize = 16;
const APP_SLICE_OVERRIDE: &str = "LUFT_APP_SLICE";
pub const CGROUPS: &str = "/sys/fs/cgroup";
const NEARBY_SLICES: [&str; 2] = ["app.slice", "background.slice"];

pub struct Scopes {
    root: PathBuf,
    marker: String,
    nearby: Vec<String>,
    apps: Apps,
    resolved: HashMap<String, Option<String>>,
    windowed: HashMap<u32, String>,
}

impl Scopes {
    pub fn new() -> Self {
        let overridden = std::env::var_os(APP_SLICE_OVERRIDE).map(PathBuf::from);
        let root = overridden.clone().unwrap_or_else(app_slice);
        let within = format!(
            "/{}",
            root.strip_prefix(CGROUPS)
                .unwrap_or(&root)
                .to_string_lossy()
        );
        let nearby = match overridden {
            Some(_) => vec![within.clone()],
            None => NEARBY_SLICES
                .iter()
                .map(|slice| format!("{}/{slice}", manager()))
                .collect(),
        };
        Self {
            marker: format!("{within}/"),
            nearby,
            root,
            apps: Apps::default(),
            resolved: HashMap::new(),
            windowed: HashMap::new(),
        }
    }

    pub fn names(&self) -> Vec<String> {
        let mut names = Vec::new();
        for name in units(&self.root) {
            if name.ends_with(".slice") {
                names.extend(
                    children(&self.root.join(&name))
                        .into_iter()
                        .map(|unit| format!("{name}/{unit}")),
                );
            } else {
                names.push(name);
            }
        }
        names
    }

    pub fn nearby(&self) -> &[String] {
        &self.nearby
    }

    pub fn path(&self, name: &str) -> PathBuf {
        self.root.join(name)
    }

    pub fn info(&self, key: &str) -> Option<&AppInfo> {
        self.apps.info(key)
    }

    pub fn name(&mut self, key: &str, name: String) {
        self.apps.named(key, name);
    }

    pub fn name_by_program(&mut self, key: &str, program: String) {
        self.apps.named_by_program(key, program);
    }

    /// Takes over whose windows are open, which can tell apps apart whose scopes don't name them.
    pub fn follow(&mut self, windowed: &Windowed) {
        let owners = windowed.owners();
        if owners != self.windowed {
            self.windowed = owners;
            self.resolved
                .retain(|_, app| app.as_deref().is_some_and(is_desktop_app));
        }
    }

    pub fn keep<'a>(&mut self, cgroups: impl Iterator<Item = &'a str>) {
        let alive: HashSet<String> = cgroups
            .filter_map(|cgroup| relative(cgroup, &self.marker))
            .collect();
        self.resolved.retain(|name, _| alive.contains(name));
    }

    pub fn app_of_cgroup(&mut self, cgroup: &str) -> Option<String> {
        self.app_of(&relative(cgroup, &self.marker)?)
    }

    pub fn app_of(&mut self, name: &str) -> Option<String> {
        if let Some(app) = self.resolved.get(name) {
            return app.clone();
        }
        let app = self.resolve(name, 0);
        self.resolved.insert(name.to_owned(), app.clone());
        app
    }

    fn resolve(&mut self, name: &str, depth: usize) -> Option<String> {
        if let Some(runtime) = self.apps.sabine_runtime(name) {
            return Some(runtime);
        }
        let unit = Unit::parse(name)?;
        if !unit.chromium()
            && let Some(app) = self.apps.resolve(&unit.id)
        {
            return Some(app);
        }
        if let Some(app) = self.window_owner(name) {
            return Some(app);
        }
        if depth > 2 {
            return None;
        }
        if let Some(app) = unit
            .suffix
            .as_deref()
            .and_then(|suffix| self.launcher(name, suffix))
        {
            return Some(app);
        }
        if let Some(app) = self.ancestor(name, unit.suffix.as_deref(), depth) {
            return Some(app);
        }
        if unit.chromium() {
            self.apps
                .resolve(&unit.id)
                .or_else(|| self.apps.sabine_host(&members(&self.path(name))))
        } else {
            (!unit.activated()).then(|| self.apps.pseudo(&unit.id))
        }
    }

    fn window_owner(&mut self, name: &str) -> Option<String> {
        if self.windowed.is_empty() {
            return None;
        }
        let owner = members(&self.path(name))
            .iter()
            .find_map(|pid| self.windowed.get(pid))?;
        self.apps.listed(owner)
    }

    fn launcher(&mut self, name: &str, suffix: &str) -> Option<String> {
        let ending = format!("-{suffix}.scope");
        let sibling = self
            .names()
            .into_iter()
            .find(|other| other != name && other.ends_with(&ending))?;
        let unit = Unit::parse(&sibling)?;
        (!unit.chromium())
            .then(|| self.apps.resolve(&unit.id))
            .flatten()
    }

    fn ancestor(&mut self, name: &str, suffix: Option<&str>, depth: usize) -> Option<String> {
        let members = members(&self.path(name));
        let mut candidates: Vec<u32> = members
            .iter()
            .copied()
            .filter(|pid| suffix.is_some_and(|suffix| suffix == pid.to_string()))
            .collect();
        candidates.extend(members.iter().take(4));
        let scope = candidates
            .into_iter()
            .find_map(|pid| ancestor_scope(pid, name, &self.marker))?;
        self.resolve(&scope, depth + 1)
    }
}

fn manager() -> String {
    let uid = unsafe { libc::getuid() };
    format!("/user.slice/user-{uid}.slice/user@{uid}.service")
}

fn app_slice() -> PathBuf {
    PathBuf::from(format!("{CGROUPS}{}/app.slice", manager()))
}

fn units(directory: &Path) -> Vec<String> {
    children(directory)
        .into_iter()
        .filter(|name| name.starts_with("app-") || name.starts_with("dbus-"))
        .collect()
}

fn children(directory: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(directory) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect()
}

fn relative(cgroup: &str, marker: &str) -> Option<String> {
    let rest = cgroup.strip_prefix(marker)?;
    let mut parts = rest.split('/');
    let first = parts.next()?;
    Some(if first.ends_with(".slice") {
        format!("{first}/{}", parts.next()?)
    } else {
        first.to_owned()
    })
}

pub fn members(path: &Path) -> Vec<u32> {
    let listed = fs::read_to_string(path.join("cgroup.procs")).unwrap_or_default();
    let own: Vec<u32> = listed
        .lines()
        .filter_map(|line| line.parse().ok())
        .collect();
    if own.is_empty() {
        nested_members(path)
    } else {
        own
    }
}

/// The processes in the groups a service or container made inside its own.
pub fn nested_members(path: &Path) -> Vec<u32> {
    children(path)
        .into_iter()
        .flat_map(|child| members(&path.join(child)))
        .collect()
}

fn ancestor_scope(pid: u32, name: &str, marker: &str) -> Option<String> {
    let mut current = parent(pid)?;
    for _ in 0..ANCESTORS {
        if let Some(scope) = relative(&read_cgroup(current), marker).filter(|scope| scope != name) {
            return Some(scope);
        }
        current = parent(current)?;
    }
    None
}

pub fn parent(pid: u32) -> Option<u32> {
    let stat = fs::read(format!("/proc/{pid}/stat")).ok()?;
    Some(Stat::parse(&stat)?.ppid).filter(|ppid| *ppid > 1)
}
