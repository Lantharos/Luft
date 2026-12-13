use std::collections::HashMap;

use crate::providers::google::{Change, File, SharedDrive, Within};

pub const MY_DRIVE: &str = "My Drive";
pub const SHARED_WITH_ME: &str = "Shared with me";
pub const SHARED_DRIVES: &str = "Shared drives";

/// A folder of the drive as Rover shows it. Drive has no folders for the top,
/// Shared with me and the list of shared drives, so those are places of their own.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub enum Place {
    Top,
    MyDrive,
    SharedWithMe,
    SharedDrives,
    Folder(String),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Shared {
    pub name: String,
    pub id: String,
}

struct Listed {
    path: String,
    items: Vec<File>,
}

pub enum Step {
    Into(Place),
    List,
    Missing,
}

/// The folders of one Google Drive that Luft has looked into, kept up to date
/// from Drive's changes so nothing is listed twice.
pub struct Tree {
    root: String,
    pub shared: Vec<Shared>,
    pub page_token: String,
    listed: HashMap<Place, Listed>,
    drive_of: HashMap<String, String>,
}

/// The name a file has in the folder: Drive allows `/` in names, rclone shows it
/// as a full-width slash.
pub fn shown(name: &str) -> String {
    name.replace('/', "／")
}

pub fn shared_names(drives: Vec<SharedDrive>) -> Vec<Shared> {
    let mut shared: Vec<Shared> = Vec::new();
    for drive in drives {
        let base = shown(&drive.name)
            .replace(['"', '='], " ")
            .trim()
            .to_owned();
        let name = (1..)
            .map(|number| match number {
                1 => base.clone(),
                number => format!("{base} {number}"),
            })
            .find(|name| !shared.iter().any(|taken| &taken.name == name))
            .expect("some number is free");
        shared.push(Shared { name, id: drive.id });
    }
    shared
}

impl Tree {
    pub fn new(root: String, shared: Vec<Shared>, page_token: String) -> Self {
        Self {
            root,
            shared,
            page_token,
            listed: HashMap::new(),
            drive_of: HashMap::new(),
        }
    }

    fn folder(&self, id: &str) -> Place {
        if id == self.root {
            Place::MyDrive
        } else {
            Place::Folder(id.to_owned())
        }
    }

    pub fn within(&self, place: &Place) -> Option<Within> {
        match place {
            Place::Top | Place::SharedDrives => None,
            Place::MyDrive => Some(Within::MyDrive),
            Place::SharedWithMe => Some(Within::SharedWithMe),
            Place::Folder(id) => Some(Within::Folder {
                id: id.clone(),
                drive: self.drive_of.get(id).cloned().or_else(|| {
                    self.shared
                        .iter()
                        .any(|drive| &drive.id == id)
                        .then(|| id.clone())
                }),
            }),
        }
    }

    pub fn step(&self, from: &Place, name: &str) -> Step {
        let into = match from {
            Place::Top => match name {
                MY_DRIVE => Some(Place::MyDrive),
                SHARED_WITH_ME => Some(Place::SharedWithMe),
                SHARED_DRIVES if !self.shared.is_empty() => Some(Place::SharedDrives),
                _ => None,
            },
            Place::SharedDrives => self
                .shared
                .iter()
                .find(|drive| drive.name == name)
                .map(|drive| Place::Folder(drive.id.clone())),
            _ => {
                let Some(items) = self.items(from) else {
                    return Step::List;
                };
                items
                    .iter()
                    .find(|item| item.is_folder() && shown(&item.name) == name)
                    .map(|item| self.folder(&item.id))
            }
        };
        into.map_or(Step::Missing, Step::Into)
    }

    pub fn items(&self, place: &Place) -> Option<&[File]> {
        self.listed.get(place).map(|listed| listed.items.as_slice())
    }

    pub fn item(&self, place: &Place, name: &str) -> Option<&File> {
        self.items(place)?
            .iter()
            .find(|item| shown(&item.name) == name)
    }

    pub fn record(&mut self, place: Place, path: String, items: Vec<File>) {
        for item in &items {
            if let Some(drive) = &item.drive_id
                && item.is_folder()
            {
                self.drive_of.insert(item.id.clone(), drive.clone());
            }
        }
        self.listed.insert(place, Listed { path, items });
    }

    /// Takes in one change and says which listed folders it changed.
    pub fn apply(&mut self, change: &Change) -> Vec<String> {
        let Some(id) = change.file_id.as_deref() else {
            return Vec::new();
        };
        let now = change
            .file
            .as_ref()
            .filter(|file| !change.removed && !file.trashed);
        let mut homes: Vec<Place> = now
            .map(|file| {
                file.parents
                    .iter()
                    .map(|parent| self.folder(parent))
                    .chain(
                        file.shared_with_me_time
                            .is_some()
                            .then_some(Place::SharedWithMe),
                    )
                    .collect()
            })
            .unwrap_or_default();
        homes.retain(|home| self.listed.contains_key(home));
        let mut touched = Vec::new();
        let mut moved_away = Vec::new();
        for (place, listed) in &mut self.listed {
            let before = listed.items.iter().position(|item| item.id == id);
            let stays = homes.contains(place);
            let old = before.map(|index| listed.items.remove(index));
            if stays && let Some(file) = now {
                listed.items.push(file.clone());
            }
            let differs = match (&old, now.filter(|_| stays)) {
                (Some(old), Some(new)) => {
                    old.name != new.name
                        || old.modified_time != new.modified_time
                        || old.mime_type != new.mime_type
                }
                (None, None) => false,
                _ => true,
            };
            if differs {
                touched.push(listed.path.clone());
            }
            if let Some(old) = old.filter(|old| old.is_folder())
                && now.is_none_or(|new| !stays || new.name != old.name)
            {
                moved_away.push(join(&listed.path, &shown(&old.name)));
            }
        }
        for gone in moved_away {
            self.listed.retain(|_, listed| !covers(&gone, &listed.path));
            touched.push(gone);
        }
        touched
    }
}

pub fn join(folder: &str, name: &str) -> String {
    if folder.is_empty() {
        name.to_owned()
    } else {
        format!("{folder}/{name}")
    }
}

fn covers(parent: &str, path: &str) -> bool {
    path == parent
        || path
            .strip_prefix(parent)
            .is_some_and(|rest| rest.starts_with('/'))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{MY_DRIVE, Place, Step, Tree, shared_names};
    use crate::providers::google::{Change, File, SharedDrive};

    fn file(id: &str, name: &str, mime: &str, parent: &str) -> File {
        serde_json::from_value(json!({
            "id": id, "name": name, "mimeType": mime, "parents": [parent], "modifiedTime": "1"
        }))
        .unwrap()
    }

    fn folder(id: &str, name: &str, parent: &str) -> File {
        file(id, name, "application/vnd.google-apps.folder", parent)
    }

    fn change(id: &str, file: Option<File>) -> Change {
        serde_json::from_value(json!({"fileId": id, "removed": file.is_none(), "file": file.map(|file| json!({
            "id": file.id, "name": file.name, "mimeType": file.mime_type, "parents": file.parents, "modifiedTime": "2"
        }))}))
        .unwrap()
    }

    fn tree() -> Tree {
        let mut tree = Tree::new("root".into(), Vec::new(), "1".into());
        tree.record(
            Place::MyDrive,
            MY_DRIVE.into(),
            vec![
                folder("plans", "Plans", "root"),
                file("a", "a.txt", "text/plain", "root"),
            ],
        );
        tree.record(
            Place::Folder("plans".into()),
            "My Drive/Plans".into(),
            vec![file(
                "doc",
                "Launch",
                "application/vnd.google-apps.document",
                "plans",
            )],
        );
        tree
    }

    #[test]
    fn paths_walk_through_listed_folders() {
        let tree = tree();
        assert!(matches!(
            tree.step(&Place::Top, MY_DRIVE),
            Step::Into(Place::MyDrive)
        ));
        assert!(
            matches!(tree.step(&Place::MyDrive, "Plans"), Step::Into(Place::Folder(id)) if id == "plans")
        );
        assert!(matches!(tree.step(&Place::MyDrive, "a.txt"), Step::Missing));
        assert!(matches!(
            tree.step(&Place::Folder("other".into()), "x"),
            Step::List
        ));
        assert!(matches!(
            tree.step(&Place::Top, "Shared drives"),
            Step::Missing
        ));
    }

    #[test]
    fn a_move_changes_both_folders() {
        let mut tree = tree();
        let touched = tree.apply(&change(
            "a",
            Some(file("a", "a.txt", "text/plain", "plans")),
        ));
        assert_eq!(touched.len(), 2);
        assert!(tree.item(&Place::Folder("plans".into()), "a.txt").is_some());
        assert!(tree.item(&Place::MyDrive, "a.txt").is_none());
    }

    #[test]
    fn changes_to_unlisted_folders_change_nothing() {
        let mut tree = tree();
        assert!(
            tree.apply(&change(
                "z",
                Some(file("z", "z", "text/plain", "elsewhere"))
            ))
            .is_empty()
        );
    }

    #[test]
    fn renaming_a_folder_forgets_what_was_inside() {
        let mut tree = tree();
        let touched = tree.apply(&change("plans", Some(folder("plans", "Ideas", "root"))));
        assert!(touched.contains(&"My Drive".to_owned()));
        assert!(touched.contains(&"My Drive/Plans".to_owned()));
        assert!(tree.items(&Place::Folder("plans".into())).is_none());
    }

    #[test]
    fn deleting_a_document_changes_its_folder() {
        let mut tree = tree();
        assert_eq!(
            tree.apply(&change("doc", None)),
            vec!["My Drive/Plans".to_owned()]
        );
    }

    #[test]
    fn shared_drives_get_distinct_names() {
        let names = shared_names(vec![
            SharedDrive {
                id: "1".into(),
                name: "Team".into(),
            },
            SharedDrive {
                id: "2".into(),
                name: "Team".into(),
            },
            SharedDrive {
                id: "3".into(),
                name: "A/B".into(),
            },
        ]);
        let names: Vec<_> = names.into_iter().map(|drive| drive.name).collect();
        assert_eq!(names, ["Team", "Team 2", "A／B"]);
    }
}
