use std::collections::BTreeSet;
use std::fs;

use luft_policy::{FilePicker, KIOSK_UNLOCKED, Policy, Shown};

use crate::accounts;
use crate::guard::{Blocked, KIOSK, ONE_APP};
use crate::places;

const SCHELF: &str = "com.lantharos.schelf";
const SETTINGS: &str = "com.lantharos.settings";
const ROVER: &str = "com.lantharos.rover";
const BROWSER: &str = "net.imput.helium.AppImage";

/// Accounts confined the same way, and the apps they may run.
struct Group<'a> {
    bit: u32,
    accounts: Vec<&'a str>,
    allowed: BTreeSet<&'a str>,
}

fn groups(policy: &Policy) -> Vec<Group<'_>> {
    let kiosk = policy.kiosk.running().map(|(account, shown)| Group {
        bit: KIOSK,
        accounts: vec![account],
        allowed: BTreeSet::from([
            SCHELF,
            match shown {
                Shown::App(app) => app,
                Shown::Site(_) => BROWSER,
            },
        ]),
    });
    let one_app = &policy.one_app;
    let one_app = (!one_app.accounts.is_empty()).then(|| {
        let picker = (one_app.file_picker == FilePicker::Documents).then_some(ROVER);
        Group {
            bit: ONE_APP,
            accounts: one_app.accounts.iter().map(String::as_str).collect(),
            allowed: [SCHELF, SETTINGS]
                .into_iter()
                .chain(picker)
                .chain(one_app.apps.iter().map(String::as_str))
                .collect(),
        }
    });
    kiosk.into_iter().chain(one_app).collect()
}

/// The accounts let out for now, and the text that lists them.
fn unlocked() -> (BTreeSet<u32>, String) {
    let text = fs::read_to_string(KIOSK_UNLOCKED).unwrap_or_default();
    let uids = text
        .lines()
        .filter_map(|line| line.trim().parse().ok())
        .collect();
    (uids, text)
}

/// Keeps the kiosk account and one-app accounts to the apps the policy allows them, and what
/// their sessions need: every other app of the system is blocked for them, and every app in
/// an app folder but those. Returns the list of accounts let out for now that it followed.
pub fn add(blocked: &mut Blocked, policy: &Policy) -> String {
    let (unlocked, listed) = unlocked();
    let mut system = None;
    for group in groups(policy) {
        let uids: Vec<u32> = accounts::uids(group.accounts)
            .into_iter()
            .filter(|uid| !unlocked.contains(uid))
            .collect();
        if uids.is_empty() {
            continue;
        }
        for uid in uids {
            *blocked.confined.entry(uid).or_default() |= group.bit;
        }
        let system = system.get_or_insert_with(places::system_apps);
        let others = system
            .iter()
            .map(String::as_str)
            .filter(|app| !group.allowed.contains(app));
        for place in places::of(others) {
            *blocked.places.entry(place).or_default() |= group.bit;
        }
        for app in group.allowed {
            blocked.apps.entry(app.to_owned()).or_default().allowed |= group.bit;
        }
    }
    listed
}
