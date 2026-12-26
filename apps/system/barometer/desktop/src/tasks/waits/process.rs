use std::fs::File;
use std::os::unix::fs::FileExt;

use crate::tasks::process::threads;

const BLOCKED: u8 = b'D';
/// As much of a thread's `stat` and `schedstat` as is needed: its state, and the time it used.
const START: usize = 64;
const PROCESS_CLOCK: libc::clockid_t = 2;

/// The processor time all threads of a process have used, in nanoseconds.
pub fn time_spent(pid: u32) -> Option<u64> {
    let clock = (!(pid as libc::clockid_t) << 3) | PROCESS_CLOCK;
    let mut time = libc::timespec {
        tv_sec: 0,
        tv_nsec: 0,
    };
    (unsafe { libc::clock_gettime(clock, &mut time) } == 0)
        .then(|| time.tv_sec as u64 * 1_000_000_000 + time.tv_nsec as u64)
}

/// A process whose threads wait for a drive while they're stuck in the kernel. I/O pressure leaves out waiting for a file system's own locks and room.
///
/// A thread that hasn't used any processor time since the last look is in the state it was in then, so only the ones that ran matter. Threads are kept in the order they last ran and read until what they used adds up to what the process used, which is after a few of them.
pub struct Process {
    pid: u32,
    spent: u64,
    threads: Vec<Thread>,
    waits: bool,
    pub key: Option<String>,
}

impl Process {
    pub fn new(pid: u32) -> Self {
        Self {
            pid,
            spent: 0,
            threads: Vec::new(),
            waits: false,
            key: None,
        }
    }

    pub fn waits(&mut self) -> Option<bool> {
        let spent = time_spent(self.pid)?;
        if spent != self.spent {
            self.look(spent)?;
            self.waits = self.threads.iter().any(|thread| thread.blocked);
        }
        Some(self.waits)
    }

    fn look(&mut self, mut spent: u64) -> Option<()> {
        let mut ran = 0;
        let mut index = 0;
        while self.spent != spent && index < self.threads.len() {
            let thread = &mut self.threads[index];
            match thread.read(self.pid) {
                None => {
                    self.threads.remove(index);
                    continue;
                }
                Some(0) => {}
                Some(used) => {
                    self.spent += used;
                    self.threads[ran..=index].rotate_right(1);
                    ran += 1;
                    if self.spent > spent {
                        spent = time_spent(self.pid)?;
                    }
                }
            }
            index += 1;
        }
        if self.spent != spent {
            self.find_threads();
            self.spent = spent;
        }
        Some(())
    }

    fn find_threads(&mut self) {
        for id in threads(self.pid) {
            if !self.threads.iter().any(|thread| thread.id == id) {
                let mut thread = Thread::new(id);
                if thread.read(self.pid).is_some() {
                    self.threads.push(Thread {
                        times: None,
                        stat: None,
                        ..thread
                    });
                }
            }
        }
    }
}

struct Thread {
    id: u32,
    spent: u64,
    blocked: bool,
    times: Option<File>,
    stat: Option<File>,
}

impl Thread {
    fn new(id: u32) -> Self {
        Self {
            id,
            spent: 0,
            blocked: false,
            times: None,
            stat: None,
        }
    }

    /// The processor time it used since it was last read, unless it has ended.
    fn read(&mut self, pid: u32) -> Option<u64> {
        let spent = field(kept(&mut self.times, pid, self.id, "schedstat")?, |times| {
            let time = times.split(|byte| *byte == b' ').next()?;
            std::str::from_utf8(time).ok()?.parse::<u64>().ok()
        })?;
        let used = spent.checked_sub(self.spent)?;
        if used == 0 {
            self.stat = None;
            return Some(0);
        }
        self.spent = spent;
        self.blocked = field(kept(&mut self.stat, pid, self.id, "stat")?, |stat| {
            let name_ends = stat.iter().rposition(|byte| *byte == b')')?;
            Some(stat.get(name_ends + 2) == Some(&BLOCKED))
        })?;
        Some(used)
    }
}

fn kept<'a>(slot: &'a mut Option<File>, pid: u32, thread: u32, name: &str) -> Option<&'a File> {
    if slot.is_none() {
        *slot = Some(File::open(format!("/proc/{pid}/task/{thread}/{name}")).ok()?);
    }
    slot.as_ref()
}

fn field<T>(file: &File, parse: impl FnOnce(&[u8]) -> Option<T>) -> Option<T> {
    let mut start = [0; START];
    let read = file.read_at(&mut start, 0).ok()?;
    parse(&start[..read])
}
