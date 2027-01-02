use std::collections::HashMap;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use super::{Control, Moment, Reading, Shared, View};
use crate::system::System;
use crate::tasks::groups::{self, EntrySampler};
use crate::tasks::{Table, WaitSampler, process_ids, read_cgroup};

const PAGE: &str = "apps";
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
    publish: &'a dyn Fn(Reading),
    system: System,
    table: Table,
    entries: EntrySampler,
    waits: Option<WaitSampler>,
    last: Instant,
    next: Instant,
    warm_up: Option<Instant>,
}

pub(super) fn run(shared: &Shared, publish: &dyn Fn(Reading)) {
    let system = System::new().expect("/proc is there to read");
    publish(Reading::Devices(Box::new(system.devices())));
    let now = Instant::now();
    let mut sampler = Sampler {
        shared,
        publish,
        system,
        table: Table::new(),
        entries: EntrySampler::new(),
        waits: None,
        last: now,
        next: now + WARM_UP,
        warm_up: None,
    };
    let _ = sampler.system.sample(unix_time(), 1.0, None);
    loop {
        match sampler.wait() {
            Wake::Changed(control) => sampler.changed(&control),
            Wake::WarmedUp(control) => {
                let moment = sampler.tasks(&control, true);
                publish(Reading::Moment(Box::new(moment)));
            }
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
                return Wake::Changed(snapshot);
            }
            if !control.view.visible {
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
        self.next = self.next.min(self.last + control.interval);
        if !control.view.visible || !control.view.page.starts_with(DRIVE_PAGES) {
            self.waits = None;
        } else if self.waits.is_none() {
            self.waits = Some(WaitSampler::new());
            (self.publish)(Reading::Moment(Box::new(Moment {
                waits: Some(Vec::new()),
                ..Moment::default()
            })));
        }
        if !shows_tasks(&control.view) || !control.entering {
            return;
        }
        let moment = self.tasks(control, false);
        if moment.catalog.is_some() {
            (self.publish)(Reading::Moment(Box::new(moment)));
        }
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
            (self.publish)(Reading::Devices(Box::new(self.system.devices())));
        }
        let page = control.view.page.as_str();
        let mut tick = self.system.sample(unix_time(), elapsed, Some(page));
        let mut moment = self.tasks(control, true);
        if let Some(waits) = &self.waits {
            let longest = waits.longest(&self.shared.scopes.lock());
            tick.waiting = Some(longest.first().map_or(0.0, |wait| wait.share));
            moment.waits = Some(longest);
        }
        moment.tick = Some(tick);
        (self.publish)(Reading::Moment(Box::new(moment)));
    }

    /// Measures what runs. Without `emit`, only new and gone processes are worth telling yet.
    fn tasks(&mut self, control: &Control, emit: bool) -> Moment {
        let view = &control.view;
        if !shows_tasks(view) {
            return Moment::default();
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
            view.system || view.everything,
        );
        drop(windows);
        let pids = if view.everything {
            process_ids()
        } else {
            let mut expanded: Vec<u32> = view
                .expanded
                .iter()
                .filter_map(|key| members.get(key))
                .flatten()
                .copied()
                .collect();
            expanded.sort_unstable();
            expanded
        };
        let gpu = if view.gpu {
            let mut all: Vec<u32> = members.values().flatten().copied().collect();
            all.sort_unstable();
            self.system.gpus.processes(&all)
        } else {
            HashMap::new()
        };
        groups::attach_gpu(&mut entries, &members, &gpu);
        let (catalog, rows) = self.table.sample(&mut scopes, &pids, view.disk, &gpu);
        let changed = !catalog.is_empty();
        Moment {
            entries: emit.then_some(entries),
            rows: (emit && (changed || !rows.is_empty())).then_some(rows),
            catalog: changed.then_some(catalog),
            ..Moment::default()
        }
    }
}

fn shows_tasks(view: &View) -> bool {
    view.visible && view.page == PAGE
}

fn unix_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as u64)
}
