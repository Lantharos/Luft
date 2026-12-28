use super::operations::{Jobs, Plan};
use crate::Sender;
use luft_dbus::runtime;
use luft_software::system::{
    repositories::{self, Draft},
    system_packages,
};
use schelf_core::{
    library::sources::{self, CheckedSource},
    operations::Job,
};
use serde_json::{Value, json};

pub fn list(out: &Sender, jobs: &mut Jobs) {
    let result = sources::list().map(|sources| json!(sources));
    jobs.retain(|key, _| !key.starts_with("source/"));
    if let Ok(Value::Array(entries)) = &result {
        for entry in entries {
            if let Some(file) = entry["file"].as_str() {
                jobs.insert(
                    format!("source/{file}"),
                    Plan {
                        job: Job::RemoveRepository { file: file.into() },
                        key: None,
                    },
                );
            }
        }
    }
    out.send("schelf.sources", &super::result(result));
}

#[derive(Default)]
pub struct Pending {
    reviewed: Option<(u64, Draft)>,
    revision: u64,
}
impl Pending {
    pub fn inspect(&mut self, source: &str) -> Result<Value, String> {
        self.reviewed = None;
        let checked = CheckedSource::check(repositories::fetch(source.trim())?)?;
        self.revision += 1;
        if !checked.added {
            self.reviewed = Some((self.revision, checked.draft));
        }
        Ok(json!({"described":checked.described,"revision":self.revision,"added":checked.added}))
    }
    pub fn trust(&self, revision: u64) -> Result<(), String> {
        if !luft_policy::Policy::load().software.package_sources {
            return Err(luft_policy::MANAGED.to_owned());
        }
        let (_, draft) = self
            .reviewed
            .as_ref()
            .filter(|(key, _)| *key == revision)
            .ok_or_else(luft_software::http::missing)?;
        runtime::block_on(system_packages::add_repository(draft))
    }
}
