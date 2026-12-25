use std::net::{Shutdown, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use crossbeam_channel::Sender;
use parking_lot::{Condvar, Mutex};

use super::network::Network;

const LAST_RETRY: Duration = Duration::from_secs(60);
const POLL_WITHOUT_PUSH: Duration = Duration::from_secs(2 * 60);
const GONE_AFTER: u32 = 2;

/// Tells an account's worker about new mail, and whether the server is telling
/// us about it by itself.
#[derive(Clone)]
pub struct Arrivals {
    pub sender: Sender<()>,
    pub live: Arc<AtomicBool>,
}

impl Arrivals {
    fn came(&self) {
        let _ = self.sender.try_send(());
    }
}

pub enum Ended {
    Unsupported,
    Renewing,
    Stopped,
}

pub struct Watch {
    state: Mutex<Watched>,
    ring: Condvar,
    arrivals: Arrivals,
}

#[derive(Default)]
struct Watched {
    stopped: bool,
    kicked: bool,
    failures: u32,
    line: Option<TcpStream>,
}

impl Watch {
    pub fn attach(&self, line: TcpStream) -> bool {
        let mut state = self.state.lock();
        if state.stopped {
            return false;
        }
        state.kicked = false;
        state.line = Some(line);
        true
    }

    pub fn listening(&self) {
        self.state.lock().failures = 0;
        self.arrivals.live.store(true, Ordering::Release);
        self.arrivals.came();
    }

    pub fn arrived(&self) {
        self.arrivals.came();
    }

    pub fn stopped(&self) -> bool {
        self.state.lock().stopped
    }

    fn lost(&self) -> Duration {
        let failures = {
            let mut state = self.state.lock();
            state.failures += 1;
            state.failures
        };
        self.arrivals.live.store(false, Ordering::Release);
        if failures == GONE_AFTER {
            self.arrivals.came();
        }
        Duration::from_secs(1 << (failures - 1).min(6)).min(LAST_RETRY)
    }

    fn rest(&self, duration: Duration) -> bool {
        let mut state = self.state.lock();
        self.ring.wait_while_for(
            &mut state,
            |state| !state.kicked && !state.stopped,
            duration,
        );
        state.kicked = false;
        !state.stopped
    }

    fn interrupt(&self, stop: bool) {
        let mut state = self.state.lock();
        state.stopped |= stop;
        state.kicked = true;
        if let Some(line) = state.line.take() {
            let _ = line.shutdown(Shutdown::Both);
        }
        self.ring.notify_all();
    }

    fn follow(&self, network: &Network, listen: impl Fn(&Self) -> Result<Ended, String>) {
        loop {
            let ended = listen(self);
            self.state.lock().line = None;
            let wait = match ended {
                Ok(Ended::Stopped) => return,
                Ok(Ended::Unsupported) => break,
                Ok(Ended::Renewing) => continue,
                Err(_) => network.patience(self.lost()),
            };
            if !self.rest(wait) {
                return;
            }
        }
        while self.rest(network.patience(POLL_WITHOUT_PUSH)) {
            self.arrived();
        }
    }
}

pub struct Push {
    watch: Arc<Watch>,
}

impl Push {
    pub fn spawn(
        name: String,
        arrivals: Arrivals,
        network: Network,
        listen: impl Fn(&Watch) -> Result<Ended, String> + Send + 'static,
    ) -> Self {
        let watch = Arc::new(Watch {
            state: Mutex::default(),
            ring: Condvar::new(),
            arrivals,
        });
        let watching = watch.clone();
        std::thread::Builder::new()
            .name(name)
            .spawn(move || watching.follow(&network, listen))
            .ok();
        Self { watch }
    }

    pub fn kick(&self) {
        self.watch.interrupt(false);
    }
}

impl Drop for Push {
    fn drop(&mut self) {
        self.watch.interrupt(true);
    }
}
