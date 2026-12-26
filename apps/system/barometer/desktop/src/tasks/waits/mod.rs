mod process;
mod processes;

use std::collections::{BTreeMap, HashMap, HashSet};
use std::time::{Duration, Instant};

use serde::Serialize;
use specta::Type;

use super::apps::{AppInfo, Scopes, is_desktop_app};
use processes::Processes;

/// Close enough together that a wait of a tenth of a second can't fall between two looks.
const BETWEEN_LOOKS: Duration = Duration::from_millis(95);
const WINDOW: Duration = Duration::from_secs(10);
const LOOKS: u32 = (WINDOW.as_millis() / BETWEEN_LOOKS.as_millis()) as u32;
const FEWEST_LOOKS: u32 = 1000 / BETWEEN_LOOKS.as_millis() as u32;
const SHOWN: usize = 8;

/// An app or service that waited for a drive in the last seconds.
#[derive(Serialize, Type)]
pub struct Wait {
    key: String,
    name: String,
    icon: Option<String>,
    pub share: f32,
}

/// The last looks, the newest in the lowest bit, set where something waited.
#[derive(Clone, Copy, Default)]
struct History(u128);

impl History {
    fn pass(&mut self, looks: u32, waiting: bool) {
        self.0 = self.0.checked_shl(looks).unwrap_or(0);
        if waiting {
            self.0 |= newest(looks);
        }
        self.0 &= newest(LOOKS);
    }
}

fn newest(looks: u32) -> u128 {
    1_u128.checked_shl(looks).map_or(u128::MAX, |bit| bit - 1)
}

pub struct WaitSampler {
    looked: Instant,
    looks: u32,
    processes: Processes,
    waited: HashMap<String, History>,
}

impl WaitSampler {
    pub fn new() -> Self {
        Self {
            looked: Instant::now(),
            looks: 0,
            processes: Processes::new(),
            waited: HashMap::new(),
        }
    }

    pub fn next_look(&self) -> Instant {
        self.looked + BETWEEN_LOOKS
    }

    /// Notes who waits right now. Someone waiting after a late look is taken to have waited since the last one.
    pub fn look(&mut self, key_of: impl FnMut(u32) -> Option<String>) {
        let now = Instant::now();
        let passed = (now - self.looked).as_secs_f32() / BETWEEN_LOOKS.as_secs_f32();
        let looks = (passed.round() as u32).max(1);
        self.looked = now;
        self.looks = (self.looks + looks).min(LOOKS);
        let mut waiting: HashSet<String> = self.processes.waiting(key_of);
        self.waited.retain(|key, history| {
            history.pass(looks, waiting.remove(key));
            history.0 != 0
        });
        for key in waiting {
            let mut history = History::default();
            history.pass(looks, true);
            self.waited.insert(key, history);
        }
    }

    /// Who waited longest, everything the person knows by one name counted together.
    pub fn longest(&self, scopes: &Scopes) -> Vec<Wait> {
        let mut named: BTreeMap<&str, (&AppInfo, History)> = BTreeMap::new();
        for (key, history) in &self.waited {
            let Some(info) = scopes.info(key) else {
                continue;
            };
            let (shown, together) = named.entry(&info.name).or_insert((info, *history));
            together.0 |= history.0;
            if is_desktop_app(key) {
                *shown = info;
            }
        }
        let looks = self.looks.max(FEWEST_LOOKS) as f32;
        let mut waits: Vec<Wait> = named
            .into_values()
            .map(|(info, history)| Wait {
                key: info.key.clone(),
                name: info.name.clone(),
                icon: info.icon.clone(),
                share: history.0.count_ones() as f32 / looks * 100.0,
            })
            .collect();
        waits.sort_by(|a, b| b.share.total_cmp(&a.share));
        waits.truncate(SHOWN);
        waits
    }
}
