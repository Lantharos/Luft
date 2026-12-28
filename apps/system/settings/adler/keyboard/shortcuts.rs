use crate::Sender;
use gio::{Settings, prelude::*};
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::shortcuts::{self, Shortcut};
use std::{cell::RefCell, collections::BTreeMap, rc::Rc, sync::OnceLock};

const MEDIA: &str = "com.lantharos.luft.media-keys";
const CUSTOM: &str = "com.lantharos.luft.custom-keybinding";
const ROOT: &str = "/com/lantharos/luft/media-keys/custom-keybindings/";
const PATHS: &str = "custom-keybindings";
const REGISTRY: &str = "global-shortcuts";

#[derive(Deserialize)]
struct Request {
    id: u32,
    command: Edit,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Edit {
    System {
        schema: String,
        key: String,
        accelerators: Option<Vec<String>>,
    },
    App {
        app: String,
        key: String,
        accelerators: Vec<String>,
    },
    Custom {
        path: Option<String>,
        name: String,
        command: String,
        binding: String,
    },
    Remove {
        path: String,
    },
}

pub struct Shortcuts {
    out: Sender,
    groups: BTreeMap<&'static str, Settings>,
    registry: Settings,
    media: Settings,
    custom: RefCell<BTreeMap<String, Settings>>,
}

fn catalog() -> &'static [Shortcut] {
    static CATALOG: OnceLock<Vec<Shortcut>> = OnceLock::new();
    CATALOG.get_or_init(shortcuts::all)
}

impl Shortcuts {
    pub fn watch(out: Sender) -> Rc<Self> {
        out.send("settings.copilot", &shortcuts::copilot_key());
        let mut groups = BTreeMap::new();
        for entry in catalog() {
            groups
                .entry(entry.schema.as_str())
                .or_insert_with(|| Settings::new(&entry.schema));
        }
        let state = Rc::new(Self {
            out,
            groups,
            registry: Settings::new("com.lantharos.luft"),
            media: Settings::new(MEDIA),
            custom: RefCell::default(),
        });
        for (&schema, group) in &state.groups {
            let weak = Rc::downgrade(&state);
            group.connect_changed(None, move |_, key| {
                if catalog()
                    .iter()
                    .any(|item| item.schema == schema && item.key == key)
                    && let Some(state) = weak.upgrade()
                {
                    state.system();
                }
            });
        }
        let weak = Rc::downgrade(&state);
        state.registry.connect_changed(Some(REGISTRY), move |_, _| {
            if let Some(state) = weak.upgrade() {
                state.apps();
            }
        });
        let weak = Rc::downgrade(&state);
        state.media.connect_changed(Some(PATHS), move |_, _| {
            if let Some(state) = weak.upgrade() {
                state.sync();
            }
        });
        state.system();
        state.apps();
        state.sync();
        state
    }
    fn system(&self) {
        let bindings = catalog()
            .iter()
            .map(|entry| {
                let values = self.groups[entry.schema.as_str()].get::<Vec<String>>(&entry.key);
                json!({"entry":entry,"accelerators":values})
            })
            .collect::<Vec<_>>();
        self.out.send("settings.shortcut.system", &bindings);
    }
    fn apps(&self) {
        let registry = self.registered();
        let mut names = BTreeMap::new();
        if let Some(apps) = registry.as_ref().and_then(Value::as_object) {
            for app in apps.keys() {
                if let Some(info) = gio_unix::DesktopAppInfo::new(&format!("{app}.desktop")) {
                    names.insert(app, info.name().to_string());
                }
            }
        }
        self.out.send(
            "settings.shortcut.apps",
            &json!({"names":names,"registered":registry}),
        );
    }
    fn registered(&self) -> Option<Value> {
        serde_json::from_str(&self.registry.string(REGISTRY)).ok()
    }
    fn paths(&self) -> Vec<String> {
        self.media.get(PATHS)
    }
    fn sync(self: &Rc<Self>) {
        let mut current = self.custom.borrow_mut();
        let paths = self.paths();
        current.retain(|path, _| paths.contains(path));
        for path in paths {
            if !path.starts_with(ROOT) || !path.ends_with('/') || path.contains("//") {
                continue;
            }
            current.entry(path.clone()).or_insert_with(|| {
                let item = Settings::with_path(CUSTOM, &path);
                let weak = Rc::downgrade(self);
                item.connect_changed(None, move |_, _| {
                    if let Some(state) = weak.upgrade() {
                        state.publish_custom();
                    }
                });
                item
            });
        }
        drop(current);
        self.publish_custom();
    }
    fn publish_custom(&self) {
        let entries=self.custom.borrow().iter().map(|(path,item)|json!({"path":path,"name":item.string("name").as_str(),"command":item.string("command").as_str(),"binding":item.string("binding").as_str()})).collect::<Vec<_>>();
        self.out.send("settings.shortcut.custom", &entries);
    }
    fn edit(&self, edit: Edit) -> Option<()> {
        match edit {
            Edit::System {
                schema,
                key,
                accelerators,
            } => {
                let group = self.groups.get(schema.as_str())?;
                if !catalog().iter().any(|e| e.schema == schema && e.key == key)
                    || !group.is_writable(&key)
                {
                    return None;
                }
                if let Some(values) = accelerators {
                    group.set(&key, values).ok()?
                } else {
                    group.reset(&key)
                }
            }
            Edit::App {
                app,
                key,
                accelerators,
            } => {
                let mut registry = self.registered()?;
                let item = registry.get_mut(&app)?.get_mut(&key)?.as_object_mut()?;
                item.insert("shortcuts".into(), json!(accelerators));
                item.insert("chosen".into(), true.into());
                self.registry
                    .set_string(REGISTRY, &registry.to_string())
                    .ok()?;
            }
            Edit::Custom {
                path,
                name,
                command,
                binding,
            } => {
                if name.trim().is_empty() || command.trim().is_empty() {
                    return None;
                }
                let mut paths = self.paths();
                let new = path.is_none();
                let path = match path {
                    Some(path) if self.custom.borrow().contains_key(&path) => path,
                    Some(_) => return None,
                    None => (0..)
                        .map(|i| format!("{ROOT}custom{i}/"))
                        .find(|p| !paths.contains(p))?,
                };
                if new && !self.media.is_writable(PATHS) {
                    return None;
                }
                let item = Settings::with_path(CUSTOM, &path);
                item.delay();
                item.set_string("name", name.trim()).ok()?;
                item.set_string("command", command.trim()).ok()?;
                item.set_string("binding", &binding).ok()?;
                item.apply();
                if new {
                    paths.push(path);
                    self.media.set(PATHS, paths).ok()?;
                }
            }
            Edit::Remove { path } => {
                let item = self.custom.borrow().get(&path)?.clone();
                let mut paths = self.paths();
                paths.retain(|p| p != &path);
                self.media.set(PATHS, paths).ok()?;
                for key in ["name", "command", "binding"] {
                    item.reset(key);
                }
            }
        }
        Some(())
    }
}

pub fn request(state: Option<&Rc<Shortcuts>>, out: &Sender, json: &str) {
    let Ok(Request { id, command }) = serde_json::from_str(json) else {
        return;
    };
    let result = state.and_then(|state| state.edit(command)).ok_or("");
    out.send("settings.device.result", &json!({"id":id,"result":result}));
}
