use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdout, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use crate::common::{fixture, job, only_entries};
use convertible_lib::engine::job::Job;
use convertible_lib::worker::{ARGUMENT, Reply, Request};
use tempfile::tempdir;

const HOLD: Duration = Duration::from_millis(100);
const STOPPING: Duration = Duration::from_secs(10);

fn slow_job(folder: &std::path::Path) -> Job {
    let mut slow = job(&[&fixture("clip.webm")], folder, "slow.webm", "webm");
    slow.options.height = Some(480);
    slow
}

struct Running(Child);

impl Running {
    fn id(&self) -> u32 {
        self.0.id()
    }

    fn signal(&self, signal: libc::c_int) {
        unsafe {
            libc::kill(self.0.id() as i32, signal);
        }
    }

    fn wait(&mut self) {
        self.0.wait().unwrap();
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        if self.0.try_wait().ok().flatten().is_none() {
            self.signal(libc::SIGCONT);
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
}

fn start(job: &Job) -> (Running, BufReader<ChildStdout>) {
    let mut worker = Command::new(env!("CARGO_BIN_EXE_convertible"))
        .arg(ARGUMENT)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let request = Request::Convert {
        job: Box::new(job.clone()),
    };
    let mut line = serde_json::to_vec(&request).unwrap();
    line.push(b'\n');
    worker.stdin.take().unwrap().write_all(&line).unwrap();
    let replies = BufReader::new(worker.stdout.take().unwrap());
    (Running(worker), replies)
}

fn next_reply(replies: &mut BufReader<ChildStdout>) -> Reply {
    let mut line = String::new();
    replies.read_line(&mut line).unwrap();
    serde_json::from_str(&line).unwrap()
}

fn wait_until_stopped(worker: &Running) {
    let tasks = format!("/proc/{}/task", worker.id());
    let stopped = || {
        let Ok(mut entries) = fs::read_dir(&tasks) else {
            return false;
        };
        entries.all(|task| {
            let Ok(task) = task else { return true };
            match fs::read_to_string(task.path().join("stat")) {
                Ok(stat) => stat
                    .rsplit_once(')')
                    .is_some_and(|(_, after_name)| after_name.trim_start().starts_with('T')),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => true,
                Err(error) => panic!("reading task stat: {error}"),
            }
        })
    };
    let deadline = Instant::now() + STOPPING;
    while !stopped() {
        assert!(Instant::now() < deadline, "the worker never stopped");
        thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn a_worker_told_to_stop_takes_its_partial_file_with_it() {
    let folder = tempdir().unwrap();
    let slow = slow_job(folder.path());
    let (mut worker, mut replies) = start(&slow);
    assert!(matches!(next_reply(&mut replies), Reply::Progress(_)));
    assert!(slow.temp.exists());
    worker.signal(libc::SIGTERM);
    worker.wait();
    assert!(only_entries(folder.path()).is_empty());
}

#[test]
fn a_paused_worker_stops_writing_and_finishes_when_resumed() {
    let folder = tempdir().unwrap();
    let slow = slow_job(folder.path());
    let (mut worker, mut replies) = start(&slow);
    assert!(matches!(next_reply(&mut replies), Reply::Progress(_)));
    worker.signal(libc::SIGSTOP);
    wait_until_stopped(&worker);
    let written = fs::metadata(&slow.temp).unwrap().len();
    thread::sleep(HOLD);
    assert_eq!(fs::metadata(&slow.temp).unwrap().len(), written);
    worker.signal(libc::SIGCONT);
    loop {
        match next_reply(&mut replies) {
            Reply::Converted(path) => {
                assert_eq!(path, slow.destination);
                break;
            }
            Reply::Failed(message) => panic!("{message}"),
            _ => {}
        }
    }
    worker.wait();
    assert_eq!(only_entries(folder.path()), ["slow.webm"]);
}
