mod opened;

use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use adler::{App, State, blocking, command};
use luft_policy::Policy;
use luft_software::http::missing;
use schelf_core::files;
use schelf_core::operations::Job;

use super::super::catalog::{self, page::Product};
use super::super::preview;
use super::super::queue::plans::{Plan, Plans};
use opened::{FileKind, Opened, job};

/// Tells whether a file is still the one that was looked at.
#[derive(PartialEq)]
struct Stamp {
    inode: u64,
    device: u64,
    changed: (i64, i64),
}

fn stamp(path: &Path) -> std::io::Result<Stamp> {
    let metadata = path.metadata()?;
    Ok(Stamp {
        inode: metadata.ino(),
        device: metadata.dev(),
        changed: (metadata.ctime(), metadata.ctime_nsec()),
    })
}

/// A file as the person saw it before they decided to install or run it.
pub struct Parcel {
    path: PathBuf,
    stamp: Stamp,
    opened: Opened,
    job: Option<Job>,
}

impl Parcel {
    fn inspect(path: &Path) -> Result<Self, String> {
        let path = path.canonicalize().map_err(|error| error.to_string())?;
        let stamp = stamp(&path).map_err(|error| error.to_string())?;
        let file = files::inspect(&path.to_string_lossy())?;
        Ok(Self {
            path,
            stamp,
            opened: Opened::from(&file),
            job: job(file),
        })
    }

    pub fn allowed(&self, policy: &Policy) -> bool {
        match &self.job {
            Some(job) => job.allowed_by(policy),
            None => self.opened.kind != FileKind::Program || policy.apps.downloaded,
        }
    }

    fn verify(&self) -> Result<(), String> {
        let now = Self::inspect(&self.path)?;
        if self.stamp == now.stamp && self.opened == now.opened {
            Ok(())
        } else {
            Err(missing())
        }
    }

    fn run(&self, token: Option<&str>) -> Result<(), String> {
        if self.opened.kind != FileKind::Program || !self.opened.runs_here {
            return Err(missing());
        }
        self.verify()?;
        schelf_lib::run_program(self.path.to_str().ok_or_else(missing)?, token)
    }

    /// What installs the file, as long as it's still what the person saw.
    pub fn approved(&self) -> Result<Plan, String> {
        self.verify()?;
        let job = self.job.clone().ok_or_else(missing)?;
        let key = format!("file:{}", self.path.display());
        Ok(Plan::new(job, Some(key)))
    }
}

/// Reads the file at `path`, which the plan `file/local` installs from then on.
#[command]
pub async fn read_file(plans: State<Plans>, path: String) -> Result<Opened, String> {
    plans.open(None);
    let parcel = blocking(move || Parcel::inspect(Path::new(&path))).await?;
    let opened = parcel.opened.clone();
    plans.open(Some(parcel));
    Ok(opened)
}

/// The same app from a store that keeps it up to date, if there is one.
#[command]
pub async fn offered_elsewhere(app: App, listing: String) -> Option<Product> {
    catalog::offered(&app, listing).await
}

/// Starts the program that was opened.
#[command]
pub async fn run_program(app: App, plans: State<Plans>) -> Result<(), String> {
    preview::refuse()?;
    let parcel = plans.opened().ok_or_else(missing)?;
    let token = app.activation_token().await;
    blocking(move || parcel.run(token.as_deref())).await
}
