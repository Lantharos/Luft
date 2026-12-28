use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::sync::{Arc, Mutex};

use adler::{Feed, Update};
use gio::glib;
use rustix::event::{EventfdFlags, eventfd};
use rustix::io::{read, write};

struct Mailbox {
    signal: OwnedFd,
    pending: Mutex<Vec<Update>>,
}

#[derive(Clone)]
pub struct Sender(Arc<Mailbox>);

impl Sender {
    pub fn send(&self, topic: &'static str, value: &(impl serde::Serialize + ?Sized)) {
        let json = serde_json::to_string(value).expect("a serializable interface update");
        let mut pending = self.0.pending.lock().unwrap();
        pending.push(Update { topic, json });
        if pending.len() == 1 {
            write(&self.0.signal, &1_u64.to_ne_bytes()).expect("wake the interface");
        }
    }
}

pub struct Bridge {
    pub sender: Sender,
    commands: async_channel::Sender<(String, String)>,
}

impl Bridge {
    pub fn new<Handler: FnMut(&str, &str) + 'static>(
        start: impl FnOnce(Sender) -> Handler + Send + 'static,
    ) -> Result<Self, adler::Error> {
        let sender = Sender(Arc::new(Mailbox {
            signal: eventfd(0, EventfdFlags::CLOEXEC)?,
            pending: Mutex::default(),
        }));
        let (commands, queue) = async_channel::unbounded::<(String, String)>();
        let out = sender.clone();
        std::thread::Builder::new()
            .name("app".into())
            .spawn(move || {
                let context = glib::MainContext::default();
                context.block_on(async move {
                    let _appearance = crate::appearance::observe(out.clone());
                    let mut handle = start(out);
                    while let Ok((topic, json)) = queue.recv().await {
                        handle(&topic, &json);
                    }
                });
            })?;
        Ok(Self { sender, commands })
    }
}

impl Feed for Bridge {
    fn fd(&self) -> Option<BorrowedFd<'_>> {
        Some(self.sender.0.signal.as_fd())
    }

    fn read(&mut self) -> Vec<Update> {
        let mailbox = &self.sender.0;
        let mut pending = mailbox.pending.lock().unwrap();
        if !pending.is_empty() {
            read(&mailbox.signal, &mut [0; 8]).expect("consume the wakeup");
        }
        std::mem::take(&mut *pending)
    }

    fn receive(&mut self, topic: &str, json: &str) -> bool {
        self.commands.try_send((topic.into(), json.into())).is_ok()
    }
}
