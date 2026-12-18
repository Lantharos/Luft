use std::collections::{BTreeMap, BTreeSet};

use anyhow::Context;
use aya::maps::HashMap;
use aya::programs::Lsm;
use aya::{Btf, Ebpf, Pod};

const PROGRAMS: [(&str, &str); 3] = [
    ("check_exec", "bprm_check_security"),
    ("check_mapping", "mmap_file"),
    ("check_mprotect", "file_mprotect"),
];
const RULE: u32 = 0;
const NAME: usize = 60;

static OBJECT: &[u8] = aya::include_bytes_aligned!(concat!(env!("OUT_DIR"), "/blocking.bpf.o"));

/// Who a place or app is blocked for: everyone but administrators, and each way an account
/// can be confined, as bits the kernel side matches against the person running it.
pub const EVERYONE: u32 = 1;
pub const KIOSK: u32 = 2;
pub const ONE_APP: u32 = 4;

/// Folders whose every child is an app named by the child's name: Flatpak's, the store's,
/// AppImages kept by Luft and the ones the image brings along to install.
const APP_FOLDERS: [[&str; 2]; 4] = [
    ["flatpak", "app"],
    ["sabine", "apps"],
    ["luft", "appimages"],
    ["luft", "preinstall"],
];

/// Who an app in an app folder is blocked for, and which confined accounts may run it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct App {
    pub blocked: u32,
    pub allowed: u32,
}

/// What the kernel holds back: places by the names of their path and apps by their ID, each
/// with who it's blocked for, the confined accounts and the administrators it lets through,
/// and who may run only the system's own programs, from the filesystems it names.
#[derive(Default, PartialEq, Eq)]
pub struct Blocked {
    pub places: BTreeMap<Vec<Vec<u8>>, u32>,
    pub apps: BTreeMap<String, App>,
    pub confined: BTreeMap<u32, u32>,
    pub administrators: BTreeSet<u32>,
    pub system_only: u32,
    pub filesystems: BTreeMap<u32, u32>,
}

impl Blocked {
    pub fn is_empty(&self) -> bool {
        self.places.is_empty()
            && self.apps.is_empty()
            && self.confined.is_empty()
            && self.system_only == 0
    }

    fn rule(&self) -> BTreeMap<u32, u32> {
        BTreeMap::from_iter((self.system_only != 0).then_some((RULE, self.system_only)))
    }
}

/// A name inside the place numbered after it, and the number the name gets and who it's
/// blocked for, as the kernel side lays them out.
type Step = [u8; NAME + 4];
type Pair = [u8; 8];

fn step(name: &[u8], parent: u32) -> Step {
    let mut step = [0; NAME + 4];
    step[..name.len()].copy_from_slice(name);
    step[NAME..].copy_from_slice(&parent.to_ne_bytes());
    step
}

fn pair(first: u32, second: u32) -> Pair {
    let mut pair = [0; 8];
    pair[..4].copy_from_slice(&first.to_ne_bytes());
    pair[4..].copy_from_slice(&second.to_ne_bytes());
    pair
}

/// The places as a tree the kernel walks down one name at a time from the top of a
/// filesystem, numbered from 1 below the top, which is 0.
fn tree(places: &BTreeMap<Vec<Vec<u8>>, u32>) -> BTreeMap<Step, Pair> {
    let mut nodes: BTreeMap<(u32, &[u8]), (u32, u32)> = BTreeMap::new();
    let mut next = 1;
    for (path, blocked) in places {
        let mut parent = 0;
        for (index, name) in path.iter().enumerate() {
            let node = nodes.entry((parent, name)).or_insert_with(|| {
                next += 1;
                (next - 1, 0)
            });
            if index + 1 == path.len() {
                node.1 |= blocked;
            }
            parent = node.0;
        }
    }
    nodes
        .into_iter()
        .map(|((parent, name), (id, blocked))| (step(name, parent), pair(id, blocked)))
        .collect()
}

/// The app folders as marks: each first name numbered from 1, and the second, inside it,
/// marked as holding apps.
fn marks() -> BTreeMap<Step, Pair> {
    let mut marks = BTreeMap::new();
    for (index, [folder, apps]) in APP_FOLDERS.iter().enumerate() {
        let id = index as u32 + 1;
        marks.insert(step(folder.as_bytes(), 0), pair(id, 0));
        marks.insert(step(apps.as_bytes(), id), pair(0, 1));
    }
    marks
}

fn name(app: &str) -> [u8; NAME] {
    let mut name = [0; NAME];
    let bytes = &app.as_bytes()[..app.len().min(NAME - 1)];
    name[..bytes.len()].copy_from_slice(bytes);
    name
}

fn sync<K: Pod + Ord, V: Pod + PartialEq>(
    ebpf: &mut Ebpf,
    map: &str,
    from: &BTreeMap<K, V>,
    to: &BTreeMap<K, V>,
) -> anyhow::Result<()> {
    let mut entries: HashMap<_, K, V> =
        HashMap::try_from(ebpf.map_mut(map).context(map.to_owned())?)?;
    for (key, value) in to {
        if from.get(key) != Some(value) {
            entries.insert(key, value, 0)?;
        }
    }
    for gone in from.keys().filter(|key| !to.contains_key(key)) {
        entries.remove(gone)?;
    }
    Ok(())
}

fn listed<K: Ord + Copy>(keys: impl Iterator<Item = K>) -> BTreeMap<K, u8> {
    keys.map(|key| (key, 1)).collect()
}

fn apps(apps: &BTreeMap<String, App>) -> BTreeMap<[u8; NAME], Pair> {
    apps.iter()
        .map(|(id, app)| (name(id), pair(app.blocked, app.allowed)))
        .collect()
}

/// The kernel's checks before a program runs or a file is mapped to run, for as long as it
/// lives.
pub struct Guard {
    ebpf: Ebpf,
    blocked: Blocked,
}

impl Guard {
    pub fn start() -> anyhow::Result<Self> {
        let mut ebpf = Ebpf::load(OBJECT).context("Couldn't load the app blocker")?;
        let btf = Btf::from_sys_fs().context("Couldn't read the kernel's types")?;
        for (program, hook) in PROGRAMS {
            let lsm: &mut Lsm = ebpf.program_mut(program).context(program)?.try_into()?;
            lsm.load(hook, &btf)
                .with_context(|| format!("Couldn't load {program}"))?;
            lsm.attach()
                .with_context(|| format!("Couldn't attach {program}"))?;
        }
        sync(&mut ebpf, "marks", &BTreeMap::new(), &marks())?;
        Ok(Self {
            ebpf,
            blocked: Blocked::default(),
        })
    }

    pub fn update(&mut self, blocked: Blocked) -> anyhow::Result<()> {
        let before = &self.blocked;
        sync(
            &mut self.ebpf,
            "administrators",
            &listed(before.administrators.iter().copied()),
            &listed(blocked.administrators.iter().copied()),
        )?;
        sync(
            &mut self.ebpf,
            "places",
            &tree(&before.places),
            &tree(&blocked.places),
        )?;
        sync(
            &mut self.ebpf,
            "apps",
            &apps(&before.apps),
            &apps(&blocked.apps),
        )?;
        sync(
            &mut self.ebpf,
            "confined",
            &before.confined,
            &blocked.confined,
        )?;
        let rule = |ebpf: &mut Ebpf| sync(ebpf, "system_only", &before.rule(), &blocked.rule());
        if blocked.system_only == 0 {
            rule(&mut self.ebpf)?;
        }
        sync(
            &mut self.ebpf,
            "filesystems",
            &before.filesystems,
            &blocked.filesystems,
        )?;
        if blocked.system_only != 0 {
            rule(&mut self.ebpf)?;
        }
        self.blocked = blocked;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn path(text: &str) -> Vec<Vec<u8>> {
        text.split('/')
            .map(|name| name.as_bytes().to_vec())
            .collect()
    }

    #[test]
    fn places_share_the_folders_above_them_and_only_the_last_is_blocked() {
        let places = BTreeMap::from([
            (path("usr/lib/game"), EVERYONE),
            (path("usr/bin/tool"), KIOSK),
            (path("usr/lib"), ONE_APP),
        ]);
        let tree = tree(&places);
        assert_eq!(tree.len(), 5);
        let blocked: Vec<u32> = tree
            .values()
            .map(|place| u32::from_ne_bytes(place[4..].try_into().unwrap()))
            .filter(|blocked| *blocked != 0)
            .collect();
        assert_eq!(blocked.len(), 3);
        assert!(blocked.contains(&ONE_APP));
    }
}
