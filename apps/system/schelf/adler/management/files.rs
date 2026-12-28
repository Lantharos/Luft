use super::operations::Plan;
use gio::prelude::FileExt;
use schelf_core::files::{self, OpenedFile};
use schelf_core::operations::Job;
use serde_json::{Value, json};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

pub fn arguments() -> Vec<PathBuf> {
    std::env::args_os()
        .skip(1)
        .filter(|arg| !arg.as_encoded_bytes().starts_with(b"-"))
        .filter_map(|arg| gio::File::for_commandline_arg(arg).path())
        .collect()
}

fn job(file: OpenedFile) -> Option<Job> {
    Some(match file {
        OpenedFile::FlatpakRef { path, .. } => Job::InstallFlatpakRef { path: path.into() },
        OpenedFile::FlatpakBundle { path, .. } => Job::InstallFlatpakBundle { path: path.into() },
        OpenedFile::FlatpakRepo { path, name, .. } => Job::AddFlatpakRepo {
            path: path.into(),
            name,
        },
        OpenedFile::AppImage {
            path, unsandboxed, ..
        } => Job::InstallAppImage {
            path: path.into(),
            full_access: unsandboxed.is_some(),
        },
        OpenedFile::Package {
            path,
            package,
            repository,
            ..
        } => Job::InstallSystemPackageFile {
            path,
            package,
            repository: repository.map(|repo| repo.draft),
        },
        OpenedFile::AppFolder {
            path,
            blocked: false,
            runs_here: true,
            ..
        } => Job::InstallFolder { path: path.into() },
        OpenedFile::Deb {
            path,
            runs_here: true,
            ..
        } => Job::InstallDeb { path: path.into() },
        _ => return None,
    })
}

#[derive(PartialEq)]
struct Stamp {
    inode: u64,
    device: u64,
    changed: (i64, i64),
}

fn stamp(path: &Path) -> Result<Stamp, String> {
    let metadata = path.metadata().map_err(|err| err.to_string())?;
    Ok(Stamp {
        inode: metadata.ino(),
        device: metadata.dev(),
        changed: (metadata.ctime(), metadata.ctime_nsec()),
    })
}

pub struct Parcel {
    path: PathBuf,
    stamp: Stamp,
    file: Value,
    job: Option<Job>,
}

impl Parcel {
    pub fn inspect(path: &Path) -> Result<Self, String> {
        let path = path.canonicalize().map_err(|err| err.to_string())?;
        let stamp = stamp(&path)?;
        let opened = files::inspect(&path.to_string_lossy())?;
        let mut file = json!(opened);
        if let Some(repo) = file["repository"].as_object_mut() {
            repo.remove("draft");
        }
        let job = job(opened);
        file["installable"] = json!(
            job.as_ref()
                .is_some_and(|job| job.allowed_by(&luft_policy::Policy::load()))
        );
        Ok(Self {
            path,
            stamp,
            file,
            job,
        })
    }

    pub fn details(&self) -> &Value {
        &self.file
    }

    pub fn approved(&self) -> Result<Plan, String> {
        let reviewed = Self::inspect(&self.path)?;
        if self.stamp != reviewed.stamp || self.file != reviewed.file {
            return Err(luft_software::http::missing());
        }
        let job = self.job.clone().ok_or_else(luft_software::http::missing)?;
        Ok(Plan { job, key: None })
    }
}
