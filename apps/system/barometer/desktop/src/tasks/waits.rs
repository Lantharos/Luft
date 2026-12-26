use std::collections::hash_map::Entry;
use std::collections::{HashMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use serde::Serialize;
use specta::Type;

use super::apps::Scopes;
use super::groups;
use crate::system::pressure::{Pressure, Waiting, share};

const WINDOW: Duration = Duration::from_secs(10);
const NOTICEABLE: f32 = 1.0;
const SHOWN: usize = 8;

/// An app or service that waited for a drive in the last seconds.
#[derive(Serialize, Type)]
pub struct Wait {
    key: String,
    name: String,
    icon: Option<String>,
    share: f32,
}

struct Waiter {
    key: String,
    pressure: Pressure,
    totals: VecDeque<(Instant, u64)>,
}

impl Waiter {
    fn record(&mut self, now: Instant, total: u64) {
        self.totals.push_back((now, total));
        while self
            .totals
            .get(1)
            .is_some_and(|(at, _)| now - *at >= WINDOW)
        {
            self.totals.pop_front();
        }
    }

    fn share(&self) -> Option<f32> {
        let (since, before) = self.totals.front()?;
        let (until, after) = self.totals.back()?;
        let elapsed = (*until - *since).as_secs_f64();
        (elapsed > 0.0).then(|| share(after - before, elapsed))
    }
}

#[derive(Default)]
pub struct WaitSampler {
    waiters: HashMap<String, Waiter>,
}

impl WaitSampler {
    pub fn close(&mut self) {
        self.waiters.clear();
    }

    /// Nothing waits longer than the whole computer does, so everything is only read again once that was noticeable.
    pub fn sample(&mut self, scopes: &mut Scopes, system: Waiting) -> Vec<Wait> {
        if self.waiters.is_empty() || system.some >= NOTICEABLE {
            self.read(scopes);
        } else {
            let now = Instant::now();
            for waiter in self.waiters.values_mut() {
                if let Some((_, total)) = waiter.totals.back().copied() {
                    waiter.record(now, total);
                }
            }
        }
        self.most(scopes)
    }

    fn read(&mut self, scopes: &mut Scopes) {
        let now = Instant::now();
        let leaves = groups::leaves(scopes, true);
        scopes.keep(leaves.iter().map(|leaf| leaf.path.as_str()));
        let alive: HashSet<&str> = leaves.iter().map(|leaf| leaf.path.as_str()).collect();
        self.waiters.retain(|path, _| alive.contains(path.as_str()));
        for leaf in leaves {
            let waiter = match self.waiters.entry(leaf.path.clone()) {
                Entry::Occupied(slot) => slot.into_mut(),
                Entry::Vacant(slot) => {
                    let Ok(pressure) = Pressure::open(leaf.absolute().join("io.pressure")) else {
                        continue;
                    };
                    slot.insert(Waiter {
                        key: leaf.key,
                        pressure,
                        totals: VecDeque::new(),
                    })
                }
            };
            if let Some(waited) = waiter.pressure.waited() {
                waiter.record(now, waited.some);
            }
        }
    }

    fn most(&self, scopes: &Scopes) -> Vec<Wait> {
        let mut shares: HashMap<&str, f32> = HashMap::new();
        for waiter in self.waiters.values() {
            if let Some(share) = waiter.share().filter(|share| *share >= NOTICEABLE) {
                let most = shares.entry(&waiter.key).or_default();
                *most = most.max(share);
            }
        }
        let mut waits: Vec<(&str, f32)> = shares.into_iter().collect();
        waits.sort_unstable_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(b.0)));
        waits.truncate(SHOWN);
        waits
            .into_iter()
            .filter_map(|(key, share)| {
                let info = scopes.info(key)?.clone();
                Some(Wait {
                    key: info.key,
                    name: info.name,
                    icon: info.icon,
                    share,
                })
            })
            .collect()
    }
}
