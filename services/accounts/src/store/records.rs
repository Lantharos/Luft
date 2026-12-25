use std::collections::BTreeMap;
use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;

use anyhow::{Context, Result};
use luft_accounts::types::{Account, Conflict, Provider, Service, Standing};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    pub id: String,
    pub provider: Provider,
    pub name: String,
    pub user: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub options: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub kept: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skipped: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub conflicts: Vec<Conflict>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sign_in_again: Option<String>,
    #[serde(default = "files")]
    pub services: Vec<Service>,
}

fn files() -> Vec<Service> {
    vec![Service::Files]
}

impl Record {
    pub fn uses(&self, service: Service) -> bool {
        self.services.contains(&service)
    }

    pub fn account(&self) -> Account {
        Account {
            id: self.id.clone(),
            provider: self.provider,
            name: self.name.clone(),
            user: self.user.clone(),
            server: self.server.clone(),
            services: self.services.clone(),
            standing: match &self.sign_in_again {
                Some(reason) => Standing::SignInAgain {
                    reason: reason.clone(),
                },
                None => Standing::Ready,
            },
        }
    }
}

pub struct Records {
    path: PathBuf,
    all: Vec<Record>,
}

impl Records {
    pub fn load(path: PathBuf) -> Result<Self> {
        let all = match fs::read(&path) {
            Ok(bytes) => match serde_json::from_slice(&bytes) {
                Ok(all) => all,
                Err(error) => {
                    let damaged = path.with_extension("json.damaged");
                    eprintln!(
                        "The account list is damaged and was kept as {}: {error}",
                        damaged.display()
                    );
                    fs::rename(&path, damaged)?;
                    Vec::new()
                }
            },
            Err(error) if error.kind() == ErrorKind::NotFound => Vec::new(),
            Err(error) => return Err(error.into()),
        };
        Ok(Self { path, all })
    }

    pub fn all(&self) -> &[Record] {
        &self.all
    }

    /// The accounts whose files are in `~/Cloud`.
    pub fn drives(&self) -> impl Iterator<Item = &Record> {
        self.all.iter().filter(|record| record.uses(Service::Files))
    }

    pub fn get(&self, id: &str) -> Option<&Record> {
        self.all.iter().find(|record| record.id == id)
    }

    pub fn edit<T>(&mut self, id: &str, change: impl FnOnce(&mut Record) -> T) -> Result<T> {
        let record = self
            .all
            .iter_mut()
            .find(|record| record.id == id)
            .context("That account isn't here anymore")?;
        let result = change(record);
        self.save()?;
        Ok(result)
    }

    pub fn add(&mut self, record: Record) -> Result<()> {
        self.all.push(record);
        self.save()
    }

    pub fn remove(&mut self, id: &str) -> Result<()> {
        self.all.retain(|record| record.id != id);
        self.save()
    }

    pub fn unique_name(&self, wanted: &str, except: Option<&str>) -> String {
        let taken = |name: &str| {
            self.all.iter().any(|record| {
                Some(record.id.as_str()) != except && record.name.eq_ignore_ascii_case(name)
            })
        };
        let base = folder_name(wanted);
        (1..)
            .map(|number| match number {
                1 => base.clone(),
                number => format!("{base} {number}"),
            })
            .find(|name| !taken(name))
            .expect("some number is free")
    }

    fn save(&self) -> Result<()> {
        luft_atomic::replace(&self.path, &serde_json::to_vec_pretty(&self.all)?)?;
        Ok(())
    }
}

fn folder_name(wanted: &str) -> String {
    let cleaned: String = wanted
        .trim()
        .chars()
        .map(|character| {
            if character == '/' || character.is_control() {
                ' '
            } else {
                character
            }
        })
        .collect();
    let cleaned = cleaned.trim().trim_start_matches('.').trim();
    if cleaned.is_empty() {
        "Cloud".to_owned()
    } else {
        cleaned.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::folder_name;

    #[test]
    fn folder_names_stay_inside_the_cloud_folder() {
        assert_eq!(folder_name("Work/Personal"), "Work Personal");
        assert_eq!(folder_name(".."), "Cloud");
        assert_eq!(folder_name("  OneDrive  "), "OneDrive");
        assert_eq!(folder_name(".hidden"), "hidden");
    }
}
