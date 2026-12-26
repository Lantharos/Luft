use std::collections::HashMap;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use luft_app::Events;

use super::{Control, Shared};
use crate::events::{CATALOG, DEVICES, ENTRIES, PROCESSES, TICK, WAITS};
use crate::system::System;
use crate::tasks::groups::{self, EntrySampler};
use crate::tasks::{Table, WaitSampler, process_ids, read_cgroup};

const PAGE: &str = "processes";
const DRIVE_PAGES: &str = "drive:";

const WARM_UP: Duration = Duration::from_millis(300);

enum Wake {
    Changed(Control),
    WarmedUp(Control),
    Look,
    Tick(Control),
}

struct Sampler<'a> {
    shared: &'a Shared,
    events: &'a Events,
    system: System,
    table: Table,
    entries: EntrySampler,
    waits: Option<WaitSampler>,
    last: Instant,
    next: Instant,
    warm_up: Option<Instant>,
}

pub(super) fn run(shared: &Shared, events: &Events, system: System) {
    let now = Instant::now();
    let mut sampler = Sampler {
        shared,
        events,
        system,
        table: Table::new(),
        entries: EntrySampler::new(),
        waits: None,
        last: now,
        next: now + shared.control.lock().interval,
        warm_up: None,
    };
    let _ = sampler.system.sample(unix_time(), 1.0, None);
    loop {
        match sampler.wait() {
            Wake::Changed(control) => sampler.changed(&control),
            Wake::WarmedUp(control) => sampler.tasks(&control, true),
            Wake::Look => sampler.look(),
            Wake::Tick(control) => sampler.tick(&control),
        }
    }
}

impl Sampler<'_> {
    fn wait(&mut self) -> Wake {
        let mut control = self.shared.control.lock();
        loop {
            if control.changed {
                let snapshot = control.clone();
                control.changed = false;
                control.entering = false;
                control.reset = false;
                return Wake::Changed(snapshot);
            }
            if !control.visible {
                self.shared.wake.wait(&mut control);
                continue;
            }
            let now = Instant::now();
            if let Some(at) = self.warm_up.filter(|at| *at < self.next)
                && now >= at
            {
                self.warm_up = None;
                return Wake::WarmedUp(control.clone());
            }
            if now >= self.next {
                return Wake::Tick(control.clone());
            }
            let look = self.waits.as_ref().map(WaitSampler::next_look);
            if look.is_some_and(|at| now >= at) {
                return Wake::Look;
            }
            let until = [self.warm_up, look]
                .into_iter()
                .flatten()
                .fold(self.next, Instant::min);
            self.shared.wake.wait_until(&mut control, until);
        }
    }

    fn changed(&mut self, control: &Control) {
        self.next = self.last + control.interval;
        if !control.visible || !control.page.starts_with(DRIVE_PAGES) {
            self.waits = None;
        } else if self.waits.is_none() {
            self.waits = Some(WaitSampler::new());
            self.events.emit(WAITS, &[]);
        }
        if !shows_tasks(control) || !(control.entering || control.reset) {
            return;
        }
        if control.reset {
            self.table.reset();
        }
        self.tasks(control, false);
        self.warm_up = Some(Instant::now() + WARM_UP);
    }

    fn look(&mut self) {
        let Some(waits) = &mut self.waits else {
            return;
        };
        waits.look(|pid| {
            let mut scopes = self.shared.scopes.lock();
            if let Some(windowed) = self.shared.windows.current().as_ref() {
                scopes.follow(windowed);
            }
            groups::key_of_cgroup(&mut scopes, &read_cgroup(pid))
        });
    }

    fn tick(&mut self, control: &Control) {
        let now = Instant::now();
        let elapsed = now.duration_since(self.last).as_secs_f64();
        self.last = now;
        self.next = (self.next + control.interval).max(now + control.interval / 2);
        self.warm_up = None;
        if self.system.refresh() {
            let devices = self.system.devices();
            if control.visible {
                self.events.emit(DEVICES, &devices);
            }
            *self.shared.devices.lock() = Some(devices);
        }
        let page = control.visible.then_some(control.page.as_str());
        let mut tick = self.system.sample(unix_time(), elapsed, page);
        self.tasks(control, true);
        if let Some(waits) = &self.waits {
            let longest = waits.longest(&self.shared.scopes.lock());
            tick.waiting = Some(longest.first().map_or(0.0, |wait| wait.share));
            self.events.emit(WAITS, &longest);
        }
        if control.visible {
            self.events.emit(TICK, &tick);
        }
        let mut history = self.shared.history.lock();
        let oldest = tick.time.saturating_sub(control.history.as_millis() as u64);
        while history.front().is_some_and(|first| first.time < oldest) {
            history.pop_front();
        }
        history.push_back(tick);
    }

    fn tasks(&mut self, control: &Control, emit: bool) {
        if !shows_tasks(control) {
            return;
        }
        let mut scopes = self.shared.scopes.lock();
        let windows = self.shared.windows.current();
        if let Some(windowed) = windows.as_ref() {
            scopes.follow(windowed);
        }
        let groups::Sampled {
            mut entries,
            members,
        } = self.entries.sample(
            &mut scopes,
            windows.as_ref(),
            &self.system.disks(),
            control.system || control.everything,
        );
        drop(windows);
        let pids = if control.everything {
            process_ids()
        } else {
            let mut expanded: Vec<u32> = control
                .expanded
                .iter()
                .filter_map(|key| members.get(key))
                .flatten()
                .copied()
                .collect();
            expanded.sort_unstable();
            expanded
        };
        let gpu = if control.gpu {
            let mut all: Vec<u32> = members.values().flatten().copied().collect();
            all.sort_unstable();
            self.system.gpus.processes(&all)
        } else {
            HashMap::new()
        };
        groups::attach_gpu(&mut entries, &members, &gpu);
        if emit {
            self.events.emit(ENTRIES, &entries);
        }
        let (catalog, rows) = self.table.sample(&mut scopes, &pids, control.disk, &gpu);
        if !catalog.is_empty() {
            self.events.emit(CATALOG, &catalog);
        }
        if emit && (!rows.is_empty() || !catalog.is_empty()) {
            self.events.emit_bytes(PROCESSES, rows);
        }
    }
}

fn shows_tasks(control: &Control) -> bool {
    control.visible && control.page == PAGE
}

fn unix_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as u64)
}
