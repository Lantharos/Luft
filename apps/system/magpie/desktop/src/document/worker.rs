use std::sync::{Arc, mpsc};
use std::thread;

use hayro::RenderCache;
use hayro::hayro_interpret::InterpreterCache;
use hayro::hayro_syntax::Pdf;
use tokio::sync::oneshot;

/// How many pages are gone through before what was kept of them is let go.
const KEEPS: usize = 48;

/// The fonts and pictures of pages, for the next ones with the same.
#[derive(Default)]
pub struct Kept<'a> {
    pub drawing: RenderCache<'a>,
    pub reading: InterpreterCache<'a>,
}

type Job = Box<dyn for<'a> FnOnce(&'a Pdf, &Kept<'a>) + Send>;

/// Goes through pages one after the other, and remembers their fonts and pictures meanwhile. It stops
/// once it's dropped.
pub struct Worker(mpsc::Sender<Job>);

impl Worker {
    pub fn new(pdf: Arc<Pdf>) -> Self {
        let (ask, asked) = mpsc::channel::<Job>();
        thread::spawn(move || {
            while let Ok(first) = asked.recv() {
                let kept = Kept::default();
                first(&pdf, &kept);
                for job in asked.iter().take(KEEPS) {
                    job(&pdf, &kept);
                }
            }
        });
        Self(ask)
    }

    /// Does something with the document, unless nobody waits for it any more.
    pub async fn run<T: Send + 'static>(
        &self,
        work: impl for<'a> FnOnce(&'a Pdf, &Kept<'a>) -> T + Send + 'static,
    ) -> Option<T> {
        let (answer, answered) = oneshot::channel();
        let job: Job = Box::new(move |pdf, kept| {
            if !answer.is_closed() {
                let _ = answer.send(work(pdf, kept));
            }
        });
        self.0.send(job).ok()?;
        answered.await.ok()
    }
}
