use super::operations::Plan;
use luft_native::text::plain;
use schelf_core::files::{self, OpenedFile};
use schelf_core::operations::Job;
use serde_json::{Value, json};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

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
        if let Some(url) = file["url"].as_str().or_else(|| file["origin"].as_str())
            && let Ok(url) = url::Url::parse(url)
            && url.has_host()
        {
            file["host"] = json!(&url[url::Position::BeforeHost..url::Position::AfterPort]);
        }
        let job = job(opened);
        file.as_object_mut().unwrap().remove("blocked");
        if let Some(text) = file["description"].as_str() {
            let blocks = (file["summary"] != text).then(|| plain(text));
            file["description"] = json!(blocks);
        }
        file["installable"] = json!(job.is_some());
        Ok(Self {
            path,
            stamp,
            file,
            job,
        })
    }

    pub fn listing_id(&self) -> Option<&str> {
        let id = match self.file["kind"].as_str()? {
            "flatpakBundle" => self.file["id"].as_str()?,
            "package" | "deb" | "appImage" => {
                self.file["desktop"].as_str()?.trim_end_matches(".desktop")
            }
            _ => return None,
        };
        (id.matches('.').count() >= 2 && gio::Application::id_is_valid(id)).then_some(id)
    }

    pub fn details(&self) -> &Value {
        &self.file
    }

    pub fn allowed(&self, policy: &luft_policy::Policy) -> bool {
        if self.file["kind"] == "program" {
            return policy.apps.downloaded;
        }
        self.job.as_ref().is_none_or(|job| job.allowed_by(policy))
    }

    fn verify(&self) -> Result<(), String> {
        let reviewed = Self::inspect(&self.path)?;
        if self.stamp != reviewed.stamp || self.file != reviewed.file {
            return Err(luft_software::http::missing());
        }
        Ok(())
    }

    pub fn run(&self, token: Option<&str>) -> Result<(), String> {
        if self.file["kind"] != "program" || self.file["runsHere"] != true {
            return Err(luft_software::http::missing());
        }
        self.verify()?;
        schelf_lib::native::run_program(
            self.path
                .to_str()
                .ok_or_else(luft_software::http::missing)?,
            token,
        )
    }

    pub fn approved(&self) -> Result<Plan, String> {
        self.verify()?;
        let job = self.job.clone().ok_or_else(luft_software::http::missing)?;
        Ok(Plan::new(
            job,
            Some(format!("file:{}", self.path.display())),
        ))
    }
}
