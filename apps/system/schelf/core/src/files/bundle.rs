use std::io::Read;

use luft_i18n::t;
use luft_software::apps::flatpak::Permissions;
use quick_xml::events::Event;

use super::{OpenedFile, gvariant, save_icon};
use crate::l10n::L10N;

/// An OSTree static delta's superblock, which a bundle is and which starts
/// with what's in it.
const BUNDLE_ICONS: [&str; 2] = ["icon-128", "icon-64"];
const MAX_APPSTREAM_BYTES: u64 = 4 * 1024 * 1024;

struct BundleMetadata<'a>(Vec<(&'a str, &'a [u8], &'a str)>);

impl BundleMetadata<'_> {
    fn value(&self, key: &str, kind: &str) -> Option<&[u8]> {
        self.0
            .iter()
            .find(|(name, _, found)| *name == key && *found == kind)
            .map(|(_, value, _)| *value)
    }

    fn text(&self, key: &str) -> Option<&str> {
        gvariant::text(self.value(key, "s")?)
    }

    fn bytes(&self, key: &str) -> Option<&[u8]> {
        self.value(key, "ay")
    }
}

#[derive(Default)]
struct BundleAppstream {
    name: Option<String>,
    summary: Option<String>,
    developer: Option<String>,
}

/// The untranslated name, summary and developer of the app in a bundle's
/// AppStream data, which describes just that app: its first component.
fn bundle_appstream(compressed: &[u8]) -> BundleAppstream {
    let mut xml = String::new();
    if flate2::read::GzDecoder::new(compressed)
        .take(MAX_APPSTREAM_BYTES + 1)
        .read_to_string(&mut xml)
        .is_err()
        || xml.len() as u64 > MAX_APPSTREAM_BYTES
    {
        return BundleAppstream::default();
    }
    let mut reader = quick_xml::Reader::from_str(&xml);
    let mut found = BundleAppstream::default();
    let (mut current, mut field, mut text) = (String::new(), None, String::new());
    loop {
        match reader.read_event() {
            Ok(Event::Start(element)) => {
                let tag: String = element.local_name().as_ref().to_owned();
                let localized = element
                    .try_get_attribute("xml:lang")
                    .ok()
                    .flatten()
                    .is_some();
                let wanted = match (current.as_str(), tag.as_str()) {
                    ("component", "name" | "summary") => Some(tag.clone()),
                    ("component", "developer_name") | ("developer", "name") => {
                        Some("developer".to_owned())
                    }
                    _ => None,
                };
                if let Some(wanted) = wanted.filter(|_| !localized) {
                    field = Some((wanted, tag.clone()));
                    text.clear();
                }
                current = tag;
            }
            Ok(Event::Text(content)) if field.is_some() => text.push_str(&content.xml10_content()),
            Ok(Event::End(element)) => {
                let tag: String = element.local_name().as_ref().to_owned();
                if let Some((wanted, _)) = field.take_if(|(_, open)| *open == tag) {
                    let slot = match wanted.as_str() {
                        "name" => &mut found.name,
                        "summary" => &mut found.summary,
                        _ => &mut found.developer,
                    };
                    slot.get_or_insert_with(|| text.trim().to_owned());
                }
                if tag == "component" {
                    break;
                }
                current = "component".into();
            }
            Ok(Event::Eof) | Err(_) => break,
            Ok(_) => {}
        }
    }
    let present = |value: Option<String>| value.filter(|value| !value.is_empty());
    BundleAppstream {
        name: present(found.name),
        summary: present(found.summary),
        developer: present(found.developer),
    }
}

pub(super) fn flatpak_bundle(path: &str) -> Result<OpenedFile, String> {
    let damaged = || t!(L10N, "core-file-damaged-flatpak");
    let file = std::fs::File::open(path).map_err(|error| error.to_string())?;
    if !file
        .metadata()
        .map_err(|error| error.to_string())?
        .is_file()
    {
        return Err(damaged());
    }
    let mapped = unsafe { memmap2::Mmap::map(&file) }.map_err(|error| error.to_string())?;
    let size = mapped.len() as u64;
    let metadata = BundleMetadata(gvariant::entries(
        gvariant::first_member(&mapped).ok_or_else(damaged)?,
    ));
    let reference = metadata.text("ref").ok_or_else(damaged)?;
    let [kind, id, _arch, branch] = reference.split('/').collect::<Vec<_>>()[..] else {
        return Err(damaged());
    };
    if kind != "app" {
        return Err(t!(L10N, "core-file-runtime"));
    }
    let declared = metadata.text("metadata");
    let runtime = declared.and_then(|keyfile| {
        keyfile
            .lines()
            .find_map(|line| line.strip_prefix("runtime="))
            .map(str::to_owned)
    });
    let BundleAppstream {
        name,
        summary,
        developer,
    } = metadata
        .bytes("appdata")
        .map(bundle_appstream)
        .unwrap_or_default();
    let icon = BUNDLE_ICONS
        .iter()
        .find_map(|key| metadata.bytes(key))
        .and_then(|bytes| save_icon(bytes, "png"));
    Ok(OpenedFile::FlatpakBundle {
        path: path.to_owned(),
        title: name.unwrap_or_else(|| id.rsplit('.').next().unwrap_or(id).to_owned()),
        id: id.to_owned(),
        branch: branch.to_owned(),
        summary,
        developer,
        icon,
        size,
        runtime,
        permissions: declared.map(Permissions::parse),
        origin: metadata
            .text("origin")
            .filter(|origin| !origin.is_empty())
            .map(str::to_owned),
    })
}
