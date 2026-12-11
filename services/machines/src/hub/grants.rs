//! What the person at the screen allowed an agent to do to one of their
//! machines: once, for the program that asked, and only for a little while.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use luft_machines::types::Action;

const VALID_FOR: Duration = Duration::from_secs(120);

struct Grant {
    caller: String,
    machine: String,
    action: Action,
    detail: String,
    until: Instant,
}

#[derive(Default)]
pub struct Grants(Mutex<Vec<Grant>>);

impl Grants {
    pub fn allow(&self, caller: &str, machine: &str, action: Action, detail: &str) {
        let mut grants = self.0.lock().unwrap();
        let now = Instant::now();
        grants.retain(|grant| grant.until > now);
        grants.push(Grant {
            caller: caller.to_owned(),
            machine: machine.to_owned(),
            action,
            detail: detail.to_owned(),
            until: now + VALID_FOR,
        });
    }

    /// Uses up a grant for exactly this, if there is one.
    pub fn take(&self, caller: &str, machine: &str, action: Action, detail: &str) -> bool {
        let mut grants = self.0.lock().unwrap();
        let now = Instant::now();
        grants.retain(|grant| grant.until > now);
        let found = grants.iter().position(|grant| {
            grant.caller == caller
                && grant.machine == machine
                && grant.action == action
                && grant.detail == detail
        });
        found.map(|index| grants.remove(index)).is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_grant_allows_the_one_thing_it_names_once() {
        let grants = Grants::default();
        grants.allow(":1.42", "m1", Action::Run, "rm -rf /tmp/x");
        assert!(!grants.take(":1.43", "m1", Action::Run, "rm -rf /tmp/x"));
        assert!(!grants.take(":1.42", "m1", Action::Run, "rm -rf /"));
        assert!(!grants.take(":1.42", "m1", Action::Delete, ""));
        assert!(grants.take(":1.42", "m1", Action::Run, "rm -rf /tmp/x"));
        assert!(!grants.take(":1.42", "m1", Action::Run, "rm -rf /tmp/x"));
    }
}
