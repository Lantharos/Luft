//! The machines, as they change.

use std::collections::BTreeSet;
use std::pin::pin;

use adler::{App, State, Topic, command};
use futures_util::StreamExt;
use luft_machines::client::{self, Refused, Signal};
use luft_machines::types::{self, Machine};

use super::pictures::{Pictures, refresh};

/// Every machine, the oldest first.
pub static MACHINES: Topic<[Machine]> = Topic::new("machines");
/// Why the machines can't be reached.
pub static FAILURE: Topic<Option<String>> = Topic::new("failure");

pub struct Library {
    app: App,
    /// The one machine the window is for, or all of them.
    only: Option<String>,
}

impl Library {
    pub fn new(app: &App, only: Option<String>) -> Self {
        Self {
            app: app.clone(),
            only,
        }
    }

    fn shows(&self, id: &str) -> bool {
        self.only.as_deref().is_none_or(|only| only == id)
    }

    async fn run(&self) -> Result<(), Refused> {
        let pictures = self.app.state::<Pictures>();
        let mut signals = pin!(client::signals().await?);
        let mut machines = client::machines().await?;
        machines.retain(|machine| self.shows(&machine.id));
        machines.sort_by_key(|machine| machine.created);
        self.app.send(&FAILURE, &None);
        self.app.send(&MACHINES, &machines);
        let mut asleep = BTreeSet::new();
        for Machine { id, state, .. } in &machines {
            if *state == types::State::Asleep {
                asleep.insert(id.clone());
            }
            refresh(&pictures, id);
        }
        while let Some(signal) = signals.next().await {
            match signal {
                Signal::Changed(machine) if self.shows(&machine.id) => {
                    let falls_asleep = machine.state == types::State::Asleep;
                    if !falls_asleep {
                        asleep.remove(&machine.id);
                    } else if asleep.insert(machine.id.clone()) {
                        refresh(&pictures, &machine.id);
                    }
                    match machines.iter_mut().find(|known| known.id == machine.id) {
                        Some(known) => *known = *machine,
                        None => machines.push(*machine),
                    }
                    self.app.send(&MACHINES, &machines);
                }
                Signal::Removed(id) if self.shows(&id) => {
                    asleep.remove(&id);
                    machines.retain(|machine| machine.id != id);
                    pictures.forget(&id);
                    self.app.send(&MACHINES, &machines);
                }
                Signal::Thumbnail(id) if self.shows(&id) => refresh(&pictures, &id),
                _ => {}
            }
        }
        Ok(())
    }
}

/// Follows the machines, which ends when they can't be reached.
#[command]
pub fn follow(library: State<Library>) {
    adler::spawn(async move {
        if let Err(refused) = library.run().await {
            library.app.send(&FAILURE, &Some(refused.to_string()));
        }
    });
}

/// Keeps the pictures of the machines and what they use fresh, or stops to.
#[command]
pub async fn watch(watching: bool) {
    let answer = if watching {
        client::watch().await
    } else {
        client::unwatch().await
    };
    if let Err(refused) = answer {
        eprintln!("Terrarium can't keep its pictures of the machines fresh: {refused}");
    }
}
