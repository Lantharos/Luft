use std::os::fd::OwnedFd;
use std::sync::Arc;

use luft_i18n::t;
use rustix::event::{EventfdFlags, PollFd, PollFlags, eventfd, poll};
use rustix::io::{Errno, read, write};
use rustix::time::{
    Itimerspec, TimerfdClockId, TimerfdFlags, TimerfdTimerFlags, Timespec, timerfd_create,
    timerfd_settime,
};

use super::Engine;
use crate::events::CHANGED;
use crate::l10n::L10N;
use crate::store::now;

const RETRY_SECONDS: i64 = 60;

/// When the next mail goes out, the next conversation comes back and the next
/// reminder is due. Nothing runs in between.
#[derive(Clone)]
pub struct Schedule(Arc<OwnedFd>);

impl Schedule {
    pub fn new() -> Self {
        let changes = eventfd(0, EventfdFlags::CLOEXEC | EventfdFlags::NONBLOCK)
            .expect("an app that just started can open files");
        Self(Arc::new(changes))
    }

    pub fn changed(&self) {
        let _ = write(&*self.0, &1u64.to_ne_bytes());
    }
}

fn arm(clock: &OwnedFd, due: Option<i64>) -> Result<(), Errno> {
    let at = Itimerspec {
        it_interval: Timespec::default(),
        it_value: Timespec {
            tv_sec: due.unwrap_or(i64::MAX),
            tv_nsec: 0,
        },
    };
    timerfd_settime(
        clock,
        TimerfdTimerFlags::ABSTIME | TimerfdTimerFlags::CANCEL_ON_SET,
        &at,
    )
    .map(drop)
}

fn run_due(engine: &Engine) -> Result<Option<i64>, String> {
    let shared = &engine.shared;
    let since = now();
    engine.send_due()?;
    if !shared.store.wake_snoozed()?.is_empty() {
        shared.events.emit(CHANGED, 0);
    }
    for reminder in shared.store.due_reminders()? {
        let Some(account) = shared.store.account(reminder.account)? else {
            continue;
        };
        if shared
            .store
            .has_reply(&reminder.message_id, &account.email)?
        {
            continue;
        }
        let thread = shared.store.nudge(&reminder.message_id)?;
        shared.notifier.show(
            &t!(L10N, "mailman-notify-no-reply"),
            &reminder.subject,
            thread,
        );
        shared.events.emit(CHANGED, account.id);
    }
    shared.store.next_due(since)
}

fn follow(engine: &Engine) -> Result<(), Errno> {
    let clock = timerfd_create(
        TimerfdClockId::Realtime,
        TimerfdFlags::CLOEXEC | TimerfdFlags::NONBLOCK,
    )?;
    let changes = &*engine.shared.schedule.0;
    let mut count = [0; 8];
    loop {
        let due = run_due(engine).unwrap_or_else(|error| {
            eprintln!("mailman: can't read what's due: {error}");
            Some(now() + RETRY_SECONDS)
        });
        match arm(&clock, due) {
            Err(Errno::CANCELED) => engine.refresh(),
            armed => armed?,
        }
        let mut waiting = [
            PollFd::new(&clock, PollFlags::IN),
            PollFd::new(changes, PollFlags::IN),
        ];
        if let Err(error) = poll(&mut waiting, None)
            && error != Errno::INTR
        {
            return Err(error);
        }
        let _ = read(changes, &mut count);
        // The clock jumps when the computer wakes up
        if read(&clock, &mut count) == Err(Errno::CANCELED) {
            engine.refresh();
        }
    }
}

pub fn start(engine: Engine) {
    std::thread::Builder::new()
        .name("schedule".into())
        .spawn(move || {
            if let Err(error) = follow(&engine) {
                eprintln!("mailman: can't follow the clock: {error}");
            }
        })
        .ok();
}
