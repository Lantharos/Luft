use std::collections::{HashMap, HashSet};
use std::fs;

use super::process::{Process, time_spent};
use crate::system::procfile::ProcFile;
use crate::tasks::process::Stat;
use crate::tasks::process_ids;

/// Every process, found without listing `/proc` again: the kernel hands out process IDs in order and says which came last.
pub struct Processes {
    load: Option<ProcFile>,
    newest: u32,
    found: u32,
    processes: HashMap<u32, Process>,
}

impl Processes {
    pub fn new() -> Self {
        Self {
            load: ProcFile::open("/proc/loadavg").ok(),
            newest: u32::MAX,
            found: u32::MAX,
            processes: HashMap::new(),
        }
    }

    /// The apps and services that have a process waiting.
    pub fn waiting(&mut self, mut key_of: impl FnMut(u32) -> Option<String>) -> HashSet<String> {
        self.find();
        let mut waiting = HashSet::new();
        self.processes.retain(|pid, process| {
            let Some(waits) = process.waits() else {
                return false;
            };
            if waits {
                if process.key.is_none() {
                    process.key = key_of(*pid);
                }
                waiting.extend(process.key.clone());
            } else {
                process.key = None;
            }
            true
        });
        waiting
    }

    /// A process gets its ID shortly before it can be found, so the IDs given out before the last look are tried twice.
    fn find(&mut self) {
        let newest = self
            .load
            .as_mut()
            .and_then(|load| {
                load.text()
                    .ok()?
                    .trim_end()
                    .rsplit(' ')
                    .next()?
                    .parse()
                    .ok()
            })
            .unwrap_or(0);
        if newest < self.newest {
            for pid in process_ids() {
                self.add(pid);
            }
            self.found = newest;
        } else {
            for pid in self.found + 1..=newest {
                if time_spent(pid).is_some() {
                    self.add(pid);
                }
            }
            self.found = self.newest;
        }
        self.newest = newest;
    }

    fn add(&mut self, pid: u32) {
        if self.processes.contains_key(&pid) {
            return;
        }
        let user = fs::read(format!("/proc/{pid}/stat"))
            .ok()
            .and_then(|stat| Stat::parse(&stat))
            .is_some_and(|stat| !stat.kernel_thread(pid));
        if user {
            self.processes.insert(pid, Process::new(pid));
        }
    }
}
