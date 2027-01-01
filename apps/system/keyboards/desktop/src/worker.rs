use std::sync::mpsc::{self, Sender};
use std::thread;

type Job<State> = Box<dyn FnOnce(&mut State) + Send>;

/// A thread that does jobs one at a time, in the order they come.
pub struct Worker<State>(Sender<Job<State>>);

impl<State> Clone for Worker<State> {
    fn clone(&self) -> Self {
        Self(self.0.clone())
    }
}

impl<State: 'static> Worker<State> {
    pub fn start(name: &str, state: impl FnOnce() -> State + Send + 'static) -> Self {
        let (sender, jobs) = mpsc::channel::<Job<State>>();
        thread::Builder::new()
            .name(name.into())
            .spawn(move || {
                let mut state = state();
                for job in jobs {
                    job(&mut state);
                }
            })
            .expect("a thread starts");
        Self(sender)
    }

    pub fn send(&self, job: impl FnOnce(&mut State) + Send + 'static) {
        self.0
            .send(Box::new(job))
            .expect("the thread outlives what it's asked for");
    }
}
