use std::fs::File;
use std::os::unix::fs::FileExt;

use crate::tasks::process::threads;

const BLOCKED: u8 = b'D';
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

/// A process and its threads, the ones that ran last first. A thread that used no processor time is still in the state it was in.
pub struct Process {
    pid: u32,
    /// The part of the process's time that its threads account for.
    explained: u64,
    threads: Vec<Thread>,
    waits: bool,
    pub key: Option<String>,
}

impl Process {
    pub fn new(pid: u32) -> Self {
        Self {
            pid,
            explained: 0,
            threads: Vec::new(),
            waits: false,
            key: None,
        }
    }

    /// Whether one of its threads is stuck in the kernel, which is how it waits for a drive. I/O pressure leaves out waiting for a file system's own locks and room.
    pub fn waits(&mut self) -> Option<bool> {
        let spent = time_spent(self.pid)?;
        if spent != self.explained {
            self.look(spent)?;
            self.waits = self.threads.iter().any(|thread| thread.blocked);
        }
        Some(self.waits)
    }

    fn look(&mut self, before: u64) -> Option<()> {
        let mut spent = before;
        let mut ran = 0;
        let mut index = 0;
        while self.explained != spent && index < self.threads.len() {
            let thread = &mut self.threads[index];
            match thread.read(self.pid) {
                None => {
                    self.threads.remove(index);
                    continue;
                }
                Some(0) => {}
                Some(used) => {
                    self.explained += used;
                    self.threads[ran..=index].rotate_right(1);
                    ran += 1;
                    if self.explained > spent {
                        spent = time_spent(self.pid)?;
                    }
                }
            }
            index += 1;
        }
        if self.explained != spent {
            self.find_threads();
            self.explained = self.explained.clamp(before, spent);
        }
        Some(())
    }

    fn find_threads(&mut self) {
        for id in threads(self.pid) {
            if self.threads.iter().any(|thread| thread.id == id) {
                continue;
            }
            let mut thread = Thread::new(id);
            if let Some(used) = thread.read(self.pid) {
                thread.close();
                self.explained += used;
                self.threads.push(thread);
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

    fn close(&mut self) {
        self.times = None;
        self.stat = None;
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
