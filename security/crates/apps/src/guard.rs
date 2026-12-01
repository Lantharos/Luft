use std::collections::{BTreeMap, BTreeSet};

use anyhow::Context;
use aya::maps::HashMap;
use aya::programs::Lsm;
use aya::{Btf, Ebpf, Pod};

const PROGRAMS: [(&str, &str); 2] = [
    ("check_exec", "bprm_check_security"),
    ("check_mapping", "mmap_file"),
];
const NAME: usize = 60;

static OBJECT: &[u8] = aya::include_bytes_aligned!(concat!(env!("OUT_DIR"), "/blocking.bpf.o"));

/// What the kernel holds back: places by the names of their path, Flatpak apps by their ID,
/// and the administrators it lets through.
#[derive(Default, PartialEq, Eq)]
pub struct Blocked {
    pub places: BTreeSet<Vec<Vec<u8>>>,
    pub flatpaks: BTreeSet<String>,
    pub administrators: BTreeSet<u32>,
}

/// A name inside the place numbered after it, and the number the name gets and whether it's
/// blocked, as the kernel side lays them out.
type Step = [u8; NAME + 4];
type Place = [u8; 8];

/// The places as a tree the kernel walks down one name at a time from the top of a
/// filesystem, numbered from 1 below the top, which is 0.
fn tree(places: &BTreeSet<Vec<Vec<u8>>>) -> BTreeMap<Step, Place> {
    let mut nodes: BTreeMap<(u32, &[u8]), (u32, bool)> = BTreeMap::new();
    let mut next = 1;
    for path in places {
        let mut parent = 0;
        for (index, name) in path.iter().enumerate() {
            let node = nodes.entry((parent, name)).or_insert_with(|| {
                next += 1;
                (next - 1, false)
            });
            node.1 |= index + 1 == path.len();
            parent = node.0;
        }
    }
    nodes
        .into_iter()
        .map(|((parent, name), (id, blocked))| {
            let mut step = [0; NAME + 4];
            step[..name.len()].copy_from_slice(name);
            step[NAME..].copy_from_slice(&parent.to_ne_bytes());
            let mut place = [0; 8];
            place[..4].copy_from_slice(&id.to_ne_bytes());
            place[4..].copy_from_slice(&u32::from(blocked).to_ne_bytes());
            (step, place)
        })
        .collect()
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
    for gone in from.keys().filter(|key| !to.contains_key(key)) {
        entries.remove(gone)?;
    }
    for (key, value) in to {
        if from.get(key) != Some(value) {
            entries.insert(key, value, 0)?;
        }
    }
    Ok(())
}

fn listed<K: Ord + Copy>(keys: impl Iterator<Item = K>) -> BTreeMap<K, u8> {
    keys.map(|key| (key, 1)).collect()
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
            "flatpaks",
            &listed(before.flatpaks.iter().map(|app| name(app))),
            &listed(blocked.flatpaks.iter().map(|app| name(app))),
        )?;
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
        let places = BTreeSet::from([path("usr/lib/game"), path("usr/bin/tool")]);
        let tree = tree(&places);
        assert_eq!(tree.len(), 5);
        let blocked: Vec<bool> = tree.values().map(|place| place[4] == 1).collect();
        assert_eq!(blocked.iter().filter(|blocked| **blocked).count(), 2);
    }
}
