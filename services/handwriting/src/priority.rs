use std::sync::mpsc::{self, Sender};

use luft_dbus::priority::idle_current_thread;
use tokio::sync::oneshot;

type Job = Box<dyn FnOnce() + Send>;

pub struct Background(Sender<Job>);

impl Background {
    pub fn start() -> Self {
        let (jobs, queue) = mpsc::channel::<Job>();
        std::thread::Builder::new()
            .name("background".into())
            .spawn(move || {
                idle_current_thread();
                queue.into_iter().for_each(|job| job());
            })
            .expect("the background thread starts");
        Self(jobs)
    }

    pub async fn run<T: Send + 'static>(&self, work: impl FnOnce() -> T + Send + 'static) -> T {
        let (done, result) = oneshot::channel();
        self.0
            .send(Box::new(move || {
                let _ = done.send(work());
            }))
            .expect("the background thread runs as long as the service");
        result.await.expect("background work always answers")
    }
}
