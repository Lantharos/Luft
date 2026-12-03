//! Electron apps keep their files, the icon among them, in `resources/app.asar`: a JSON
//! header listing each file's offset and size, followed by the files themselves.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::apps::appimage::{Icon, IconSize};

const ARCHIVE: &str = "resources/app.asar";
const MAX_HEADER: u32 = 64 << 20;
const MAX_FILE: u64 = 16 << 20;

pub struct Electron {
    file: File,
    unpacked: PathBuf,
    data: u64,
    header: Value,
    package: Option<Value>,
}

impl Electron {
    pub fn open(folder: &Path) -> Option<Self> {
        let path = folder.join(ARCHIVE);
        let mut file = File::open(&path).ok()?;
        let mut sizes = [0u8; 16];
        file.read_exact(&mut sizes).ok()?;
        let word =
            |index: usize| u32::from_le_bytes(sizes[index * 4..index * 4 + 4].try_into().unwrap());
        let length = word(3);
        if length > MAX_HEADER {
            return None;
        }
        let mut header = vec![0u8; length as usize];
        file.read_exact(&mut header).ok()?;
        let mut electron = Self {
            file,
            unpacked: path.with_extension("asar.unpacked"),
            data: 8 + u64::from(word(1)),
            header: serde_json::from_slice(&header).ok()?,
            package: None,
        };
        electron.package = electron
            .read("package.json")
            .and_then(|bytes| serde_json::from_slice(&bytes).ok());
        Some(electron)
    }

    fn node(&self, path: &str) -> Option<&Value> {
        path.split('/')
            .try_fold(&self.header, |node, part| node.get("files")?.get(part))
    }

    fn read(&mut self, path: &str) -> Option<Vec<u8>> {
        let node = self.node(path)?;
        let size = node
            .get("size")?
            .as_u64()
            .filter(|size| *size <= MAX_FILE)?;
        if node.get("unpacked").and_then(Value::as_bool) == Some(true) {
            return std::fs::read(self.unpacked.join(path)).ok();
        }
        let offset: u64 = node.get("offset")?.as_str()?.parse().ok()?;
        self.file.seek(SeekFrom::Start(self.data + offset)).ok()?;
        let mut bytes = vec![0u8; size as usize];
        self.file.read_exact(&mut bytes).ok()?;
        Some(bytes)
    }

    fn listed(&self, folder: &str) -> Vec<String> {
        self.node(folder)
            .and_then(|node| node.get("files"))
            .and_then(Value::as_object)
            .map(|files| {
                files
                    .keys()
                    .map(|name| format!("{folder}/{name}"))
                    .collect()
            })
            .unwrap_or_default()
    }

    fn field(&self, key: &str) -> Option<&str> {
        self.package
            .as_ref()?
            .get(key)?
            .as_str()
            .filter(|value| !value.is_empty())
    }

    pub fn name(&self) -> Option<&str> {
        self.field("productName")
    }

    pub fn summary(&self) -> Option<&str> {
        self.field("description")
    }

    pub fn version(&self) -> Option<&str> {
        self.field("version")
    }

    /// The name its windows go by, which the app menu matches them to the app with.
    pub fn window_class(&self) -> Option<&str> {
        self.field("desktopName")
            .map(|name| name.trim_end_matches(".desktop"))
            .or_else(|| self.field("name"))
    }

    /// The largest of the icons Electron apps usually keep.
    pub fn icon(&mut self, program: &str) -> Option<Icon> {
        let mut paths = vec![format!("{program}.png"), "icon.png".to_owned()];
        paths.extend(
            self.listed("resources/linux")
                .into_iter()
                .filter(|path| path.ends_with(".png")),
        );
        paths
            .iter()
            .filter_map(|path| self.read(path))
            .filter_map(|bytes| {
                Some(Icon {
                    size: IconSize::of_png(&bytes)?,
                    bytes,
                    extension: "png",
                })
            })
            .max_by_key(|icon| icon.size)
    }
}
