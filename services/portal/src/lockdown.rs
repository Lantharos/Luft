use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gio::prelude::*;

use crate::portal::PATH;
use crate::schemas;

const INTERFACE: &str = "org.freedesktop.impl.portal.Lockdown";
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Lockdown">
  <property name="disable-printing" type="b" access="read"/>
  <property name="disable-save-to-disk" type="b" access="read"/>
  <property name="disable-application-handlers" type="b" access="read"/>
  <property name="disable-location" type="b" access="read"/>
  <property name="disable-camera" type="b" access="read"/>
  <property name="disable-microphone" type="b" access="read"/>
  <property name="disable-sound-output" type="b" access="read"/>
</interface></node>"#;

struct Source {
    property: &'static str,
    schema: &'static str,
    key: &'static str,
    inverted: bool,
}

const SOURCES: [Source; 7] = [
    Source {
        property: "disable-printing",
        schema: "org.gnome.desktop.lockdown",
        key: "disable-printing",
        inverted: false,
    },
    Source {
        property: "disable-save-to-disk",
        schema: "org.gnome.desktop.lockdown",
        key: "disable-save-to-disk",
        inverted: false,
    },
    Source {
        property: "disable-application-handlers",
        schema: "org.gnome.desktop.lockdown",
        key: "disable-application-handlers",
        inverted: false,
    },
    Source {
        property: "disable-location",
        schema: "org.gnome.system.location",
        key: "enabled",
        inverted: true,
    },
    Source {
        property: "disable-camera",
        schema: "org.gnome.desktop.privacy",
        key: "disable-camera",
        inverted: false,
    },
    Source {
        property: "disable-microphone",
        schema: "org.gnome.desktop.privacy",
        key: "disable-microphone",
        inverted: false,
    },
    Source {
        property: "disable-sound-output",
        schema: "org.gnome.desktop.privacy",
        key: "disable-sound-output",
        inverted: false,
    },
];

pub struct LockdownPortal {
    _registration: gio::RegistrationId,
    _watched: Vec<gio::Settings>,
}

pub fn register(connection: &gio::DBusConnection) -> anyhow::Result<LockdownPortal> {
    let values = Rc::new(RefCell::new(HashMap::<&'static str, bool>::new()));
    let mut opened: HashMap<&'static str, Option<gio::Settings>> = HashMap::new();

    for source in &SOURCES {
        let Some(settings) = opened
            .entry(source.schema)
            .or_insert_with(|| schemas::open(source.schema))
            .as_ref()
            .cloned()
        else {
            continue;
        };
        values.borrow_mut().insert(
            source.property,
            settings.boolean(source.key) != source.inverted,
        );
        let values = values.clone();
        let bus = connection.clone();
        let (property, inverted) = (source.property, source.inverted);
        settings.connect_changed(Some(source.key), move |settings, key| {
            let value = settings.boolean(key) != inverted;
            values.borrow_mut().insert(property, value);
            let changed = HashMap::from([(property, value.to_variant())]);
            let invalidated: Vec<&str> = Vec::new();
            let _ = bus.emit_signal(
                None,
                PATH,
                "org.freedesktop.DBus.Properties",
                "PropertiesChanged",
                Some(&(INTERFACE, changed, invalidated).to_variant()),
            );
        });
    }

    let node = gio::DBusNodeInfo::for_xml(XML)?;
    let interface = node
        .lookup_interface(INTERFACE)
        .ok_or_else(|| anyhow::anyhow!("the {INTERFACE} interface is missing"))?;
    let reader = values.clone();
    let registration = connection
        .register_object(PATH, &interface)
        .property(move |_, _, _, _, name| {
            reader
                .borrow()
                .get(name)
                .copied()
                .unwrap_or(false)
                .to_variant()
        })
        .build()?;

    Ok(LockdownPortal {
        _registration: registration,
        _watched: opened.into_values().flatten().collect(),
    })
}
