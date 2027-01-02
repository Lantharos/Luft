use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::mem::discriminant;
use std::sync::Arc;

use adler::App;
use luft_policy::Policy;
use schelf_core::operations::{Job, Request};

use super::super::library::file::Parcel;
use super::super::policy::{POLICY, Rules, desktop_allowed};

/// What the opened file is called among the plans.
pub const OPENED: &str = "file/local";

/// Something a page offers to do.
#[derive(Clone)]
pub struct Plan {
    job: Job,
    /// What the work is for, such as an installed app.
    key: Option<String>,
    members: Vec<String>,
}

impl Plan {
    pub fn new(job: Job, key: Option<String>) -> Self {
        Self {
            job,
            key,
            members: Vec::new(),
        }
    }

    pub fn allowed_by(&self, policy: &Policy) -> bool {
        self.job.allowed_by(policy)
    }

    /// The request for the work `id` offers, called `title`.
    fn request(self, id: &str, title: String) -> Request {
        let key = self.key.unwrap_or_else(|| match &self.job {
            Job::InstallStore { id, .. } => format!("schelf:{id}"),
            Job::InstallFlathub { id } => format!("flathub:{id}"),
            Job::InstallSystemPackages { packages } if packages.len() == 1 => {
                format!("system/{}", packages[0])
            }
            _ => id.to_owned(),
        });
        Request {
            key,
            title,
            members: self.members,
            job: self.job,
        }
    }

    /// Several updates of Flatpak apps in one installation as one job, which downloads what they
    /// share once.
    pub fn together(plans: impl IntoIterator<Item = Self>) -> Option<Self> {
        let mut plans = plans.into_iter();
        let mut batch = plans.next()?;
        for plan in plans {
            let (
                Job::UpdateFlatpaks {
                    installation,
                    references,
                },
                Job::UpdateFlatpaks {
                    installation: other,
                    references: more,
                },
            ) = (&mut batch.job, plan.job)
            else {
                return None;
            };
            if *installation != other {
                return None;
            }
            references.extend(more);
            batch.members.extend(plan.key);
        }
        Some(batch)
    }
}

/// Everything the pages of this window offer to do, by the name they ask for it with, and what the
/// organization says about it.
pub struct Plans {
    app: App,
    policy: RefCell<Policy>,
    known: RefCell<HashMap<String, Plan>>,
    opened: RefCell<Option<Arc<Parcel>>>,
    sent: RefCell<Option<Rules>>,
    offers: Cell<u32>,
}

impl Plans {
    pub fn new(app: App, policy: Policy) -> Self {
        let plans = Self {
            app,
            policy: RefCell::new(policy),
            known: RefCell::default(),
            opened: RefCell::default(),
            sent: RefCell::default(),
            offers: Cell::new(0),
        };
        plans.publish();
        plans
    }

    pub fn adopt(&self, policy: Policy) {
        self.policy.replace(policy);
        self.publish();
    }

    pub fn desktop_allowed(&self) -> bool {
        desktop_allowed(&self.policy.borrow())
    }

    /// Swaps everything offered under `prefix` for `plans`.
    pub fn replace(&self, prefix: &str, plans: impl IntoIterator<Item = (String, Plan)>) {
        let mut known = self.known.borrow_mut();
        known.retain(|id, _| !id.starts_with(prefix));
        known.extend(plans);
        drop(known);
        self.publish();
    }

    /// Offers to install an app as its page shows it now, and gives the name to ask for it with.
    pub fn offer(&self, app: &str, job: Job) -> String {
        let count = self.offers.get() + 1;
        self.offers.set(count);
        let prefix = format!("install/{app}@");
        let id = format!("{prefix}{count}");
        self.replace(&prefix, [(id.clone(), Plan::new(job, None))]);
        id
    }

    pub fn open(&self, parcel: Option<Parcel>) {
        self.opened.replace(parcel.map(Arc::new));
        self.publish();
    }

    pub fn opened(&self) -> Option<Arc<Parcel>> {
        self.opened.borrow().clone()
    }

    pub fn get(&self, id: &str) -> Option<Plan> {
        self.known.borrow().get(id).cloned()
    }

    /// The updates among `ids` the organization allows.
    pub fn updates(&self, ids: &[String]) -> Vec<Plan> {
        let policy = self.policy.borrow();
        ids.iter()
            .filter(|id| id.starts_with("update/"))
            .filter_map(|id| self.get(id))
            .filter(|plan| plan.allowed_by(&policy))
            .collect()
    }

    pub fn request(&self, mut plan: Plan, id: &str, title: String) -> Request {
        if matches!(plan.job, Job::UpdateSystemPackages | Job::UpdateDebs) {
            let known = self.known.borrow();
            plan.members = known
                .values()
                .filter(|other| {
                    discriminant(&other.job) == discriminant(&plan.job) && other.key != plan.key
                })
                .filter_map(|other| other.key.clone())
                .collect();
        }
        plan.request(id, title)
    }

    fn publish(&self) {
        let policy = self.policy.borrow();
        let mut blocked: Vec<_> = self
            .known
            .borrow()
            .iter()
            .filter(|(_, plan)| !plan.allowed_by(&policy))
            .map(|(id, _)| id.clone())
            .collect();
        blocked.sort();
        let opened = self.opened.borrow();
        if opened.as_ref().is_some_and(|file| !file.allowed(&policy)) {
            blocked.push(OPENED.to_owned());
        }
        let rules = Rules {
            desktop: desktop_allowed(&policy),
            downloaded: policy.apps.downloaded,
            sources: policy.software.package_sources,
            blocked,
        };
        if self.sent.borrow().as_ref() != Some(&rules) {
            self.app.send(&POLICY, &rules);
            self.sent.replace(Some(rules));
        }
    }
}
