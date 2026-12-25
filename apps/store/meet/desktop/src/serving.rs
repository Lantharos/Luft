use std::io::{self, BufRead, BufReader, Read, Write};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::protocol::{Call, Progress, Reply, Request, Stage};

const PROGRESS_INTERVAL: Duration = Duration::from_millis(250);

pub struct Context {
    replies: Mutex<Box<dyn Write + Send>>,
    last: Mutex<Option<(Stage, Instant)>>,
}

impl Context {
    pub fn new(replies: impl Write + Send + 'static) -> Self {
        Self {
            replies: Mutex::new(Box::new(replies)),
            last: Mutex::new(None),
        }
    }

    fn send(&self, reply: &Reply) -> io::Result<()> {
        let mut line = serde_json::to_vec(reply).expect("replies always serialize");
        line.push(b'\n');
        let mut replies = self.replies.lock().expect("replies lock");
        replies.write_all(&line)?;
        replies.flush()
    }

    pub fn progress(&self, stage: Stage, done: u64, total: u64) {
        let _ = self.advance(stage, done, total);
    }

    /// Reports the progress of a copy, and fails once Meet Luft has closed so the copy stops.
    pub fn advance(&self, stage: Stage, done: u64, total: u64) -> io::Result<()> {
        let mut last = self.last.lock().expect("progress lock");
        let due = last
            .is_none_or(|(previous, at)| previous != stage || at.elapsed() >= PROGRESS_INTERVAL);
        if due || done == total {
            *last = Some((stage, Instant::now()));
            self.send(&Reply::Progress(Progress { stage, done, total }))?;
        }
        Ok(())
    }
}

pub fn serve(
    calls: impl Read,
    context: &Context,
    handle: impl Fn(&Context, Call) -> Result<Value, String>,
) {
    for line in BufReader::new(calls).lines() {
        let Ok(line) = line else { break };
        let Ok(request) = serde_json::from_str::<Request>(&line) else {
            continue;
        };
        let reply = match handle(context, request.call) {
            Ok(value) => Reply::Done {
                id: request.id,
                value,
            },
            Err(error) => Reply::Failed {
                id: request.id,
                error,
            },
        };
        if context.send(&reply).is_err() {
            break;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_copy_stops_once_the_app_has_closed() {
        let (mut app, replies) = io::pipe().unwrap();
        let context = Context::new(replies);
        context.advance(Stage::Downloading, 1, 3).unwrap();
        let mut line = [0; 1];
        app.read_exact(&mut line).unwrap();
        drop(app);
        std::thread::sleep(PROGRESS_INTERVAL);
        let stopped = context.advance(Stage::Downloading, 2, 3).unwrap_err();
        assert_eq!(stopped.kind(), io::ErrorKind::BrokenPipe);
    }
}
