use std::collections::{HashMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use serde::Serialize;
use specta::Type;

use super::apps::{Scopes, members};
use super::groups;
use super::process::blocked;

const WINDOW: Duration = Duration::from_secs(10);
const SHORTEST_INTERVAL: Duration = Duration::from_millis(900);
const NOTICEABLE: f32 = 15.0;
const SHOWN: usize = 8;

/// An app or service that waited for a drive in the last seconds.
#[derive(Serialize, Type)]
pub struct Wait {
    key: String,
    name: String,
    icon: Option<String>,
    pub share: f32,
}

pub struct WaitSampler {
    last: Instant,
    waited: HashMap<String, VecDeque<(Instant, Duration)>>,
}

impl WaitSampler {
    pub fn new() -> Self {
        Self {
            last: Instant::now(),
            waited: HashMap::new(),
        }
    }

    pub fn sample(&mut self, scopes: &mut Scopes) -> Vec<Wait> {
        let now = Instant::now();
        let elapsed = now - self.last;
        if elapsed >= SHORTEST_INTERVAL {
            self.last = now;
            for key in waiting(scopes) {
                self.waited
                    .entry(key)
                    .or_default()
                    .push_back((now, elapsed));
            }
        }
        self.waited.retain(|_, waited| {
            while waited.front().is_some_and(|(at, _)| now - *at >= WINDOW) {
                waited.pop_front();
            }
            !waited.is_empty()
        });
        self.longest(scopes)
    }

    fn longest(&self, scopes: &Scopes) -> Vec<Wait> {
        let mut shares: Vec<(&str, f32)> = self
            .waited
            .iter()
            .map(|(key, waited)| (key.as_str(), share(waited)))
            .filter(|(_, share)| *share >= NOTICEABLE)
            .collect();
        shares.sort_unstable_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(b.0)));
        shares.truncate(SHOWN);
        shares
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

fn waiting(scopes: &mut Scopes) -> HashSet<String> {
    let leaves = groups::leaves(scopes, true);
    scopes.keep(leaves.iter().map(|leaf| leaf.path.as_str()));
    leaves
        .into_iter()
        .filter(|leaf| members(&leaf.absolute()).into_iter().any(blocked))
        .map(|leaf| leaf.key)
        .collect()
}

fn share(waited: &VecDeque<(Instant, Duration)>) -> f32 {
    let total: Duration = waited.iter().map(|(_, waited)| *waited).sum();
    (total.as_secs_f32() / WINDOW.as_secs_f32() * 100.0).min(100.0)
}
