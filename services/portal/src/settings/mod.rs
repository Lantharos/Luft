mod accent;
mod fontconfig;
mod posture;

use std::any::Any;
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;

use gio::glib::Variant;
use gio::prelude::*;

use crate::schemas::{
    self, A11Y_INTERFACE, APP_VISIBLE_KESTREL_KEYS, APPEARANCE, INTERFACE, KESTREL, PEN, PEN_HAND,
};

use accent::Rgb;
use posture::Posture;

const PATH: &str = "/org/freedesktop/portal/desktop";
const FONTCONFIG: &str = "org.gnome.fontconfig";
const SERIAL: &str = "serial";
const ACCENT_COLOR: &str = "accent-color";
const TABLET_MODE: &str = "tablet-mode";
const KEYBOARD: &str = "keyboard-attached";
const SETTINGS: &str = "org.freedesktop.impl.portal.Settings";
const VERSION: u32 = 2;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Settings">
  <method name="ReadAll"><arg type="as" direction="in"/><arg type="a{sa{sv}}" direction="out"/></method>
  <method name="Read"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
  <signal name="SettingChanged"><arg type="s"/><arg type="s"/><arg type="v"/></signal>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

type Namespace = HashMap<String, Variant>;

pub struct SettingsPortal {
    connection: gio::DBusConnection,
    schemas: Vec<(&'static str, gio::Settings)>,
    pen: Option<gio::Settings>,
    accent: Cell<Option<Rgb>>,
    posture: Cell<Option<Posture>>,
    fontconfig_serial: Cell<i32>,
    followed: RefCell<Vec<Box<dyn Any>>>,
}

impl SettingsPortal {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        let schemas = schemas::SHARED
            .into_iter()
            .chain([KESTREL])
            .filter_map(|id| Some((id, schemas::open(id)?)))
            .collect();
        let portal = Rc::new(Self {
            connection,
            schemas,
            pen: schemas::open(PEN),
            accent: Cell::new(None),
            posture: Cell::new(None),
            fontconfig_serial: Cell::new(0),
            followed: RefCell::default(),
        });
        portal.watch();
        portal.follow();
        portal
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let node = gio::DBusNodeInfo::for_xml(XML)?;
        let interface = node
            .lookup_interface(SETTINGS)
            .ok_or_else(|| anyhow::anyhow!("the Settings interface is missing"))?;
        let portal = self.clone();
        Ok(self
            .connection
            .register_object(PATH, &interface)
            .method_call(move |_, _, _, _, method, parameters, invocation| {
                portal.call(method, &parameters, invocation)
            })
            .property(|_, _, _, _, _| VERSION.to_variant())
            .build()?)
    }

    fn call(&self, method: &str, parameters: &Variant, invocation: gio::DBusMethodInvocation) {
        match (
            method,
            parameters.get::<(Vec<String>,)>(),
            parameters.get::<(String, String)>(),
        ) {
            ("ReadAll", Some((patterns,)), _) => {
                invocation.return_value(Some(&(self.read_all(&patterns),).to_variant()))
            }
            ("Read", _, Some((namespace, key))) => match self.value(&namespace, &key) {
                Some(value) => invocation.return_value(Some(&(value,).to_variant())),
                None => invocation.return_dbus_error(
                    "org.freedesktop.portal.Error.NotFound",
                    &format!("{namespace} {key} is not provided here"),
                ),
            },
            _ => invocation.return_dbus_error(
                "org.freedesktop.DBus.Error.UnknownMethod",
                &format!("{method} is not a Settings method"),
            ),
        }
    }

    fn watch(self: &Rc<Self>) {
        for (id, settings) in &self.schemas {
            let id = *id;
            let portal = Rc::downgrade(self);
            settings.connect_changed(None, move |_, key| {
                if let Some(portal) = portal.upgrade() {
                    portal.changed(id, key);
                }
            });
        }
        if let Some(pen) = &self.pen {
            let portal = Rc::downgrade(self);
            pen.connect_changed(Some("hand"), move |_, _| {
                if let Some(portal) = portal.upgrade() {
                    portal.emit_value(KESTREL, PEN_HAND);
                }
            });
        }
    }

    fn follow(self: &Rc<Self>) {
        let portal = Rc::downgrade(self);
        let accent = accent::follow(&self.connection, move |color| {
            if let Some(portal) = portal.upgrade()
                && portal.accent.replace(color) != color
            {
                portal.emit_value(APPEARANCE, ACCENT_COLOR);
            }
        });
        let portal = Rc::downgrade(self);
        let fontconfig = fontconfig::follow(&self.connection, move || {
            if let Some(portal) = portal.upgrade() {
                portal
                    .fontconfig_serial
                    .set(portal.fontconfig_serial.get() + 1);
                portal.emit_value(FONTCONFIG, SERIAL);
            }
        });
        let mut followed = self.followed.borrow_mut();
        followed.push(Box::new(accent));
        followed.push(Box::new(fontconfig));
        let portal = Rc::downgrade(self);
        match posture::follow(move |posture| {
            let Some(portal) = portal.upgrade() else {
                return;
            };
            let Some(before) = portal.posture.replace(Some(posture)) else {
                return;
            };
            if before.tablet != posture.tablet {
                portal.emit_value(KESTREL, TABLET_MODE);
            }
            if before.keyboard != posture.keyboard {
                portal.emit_value(KESTREL, KEYBOARD);
            }
        }) {
            Ok(desk) => followed.push(Box::new(desk)),
            Err(error) => {
                eprintln!("luft-portal: tablet mode and keyboards can't be followed: {error}")
            }
        }
    }

    fn read_all(&self, patterns: &[String]) -> HashMap<String, Namespace> {
        self.schemas
            .iter()
            .map(|(id, _)| *id)
            .chain([APPEARANCE, FONTCONFIG])
            .filter(|namespace| schemas::matches(namespace, patterns))
            .map(|namespace| (namespace.to_owned(), self.namespace(namespace)))
            .collect()
    }

    fn namespace(&self, namespace: &str) -> Namespace {
        if namespace == APPEARANCE {
            return self.appearance();
        }
        if namespace == FONTCONFIG {
            return self.fontconfig();
        }
        let keys = match namespace {
            KESTREL => APP_VISIBLE_KESTREL_KEYS
                .into_iter()
                .chain(self.pen.as_ref().map(|_| PEN_HAND))
                .chain(
                    self.posture
                        .get()
                        .map(|_| [TABLET_MODE, KEYBOARD])
                        .into_iter()
                        .flatten(),
                )
                .map(String::from)
                .collect(),
            _ => self
                .settings(namespace)
                .map(schemas::keys)
                .unwrap_or_default(),
        };
        keys.into_iter()
            .filter_map(|key| Some((key.clone(), self.value(namespace, &key)?)))
            .collect()
    }

    fn value(&self, namespace: &str, key: &str) -> Option<Variant> {
        if namespace == APPEARANCE {
            return self.appearance().remove(key);
        }
        if namespace == FONTCONFIG {
            return self.fontconfig().remove(key);
        }
        if namespace == KESTREL && key == TABLET_MODE {
            return Some(self.posture.get()?.tablet.to_variant());
        }
        if namespace == KESTREL && key == KEYBOARD {
            return Some(self.posture.get()?.keyboard.to_variant());
        }
        if namespace == KESTREL && key == PEN_HAND {
            return Some(self.pen.as_ref()?.value("hand"));
        }
        if namespace == KESTREL && !APP_VISIBLE_KESTREL_KEYS.contains(&key) {
            return None;
        }
        let settings = self.settings(namespace)?;
        if !schemas::has_key(settings, key) {
            return None;
        }
        if namespace == INTERFACE && key == "gtk-theme" && self.high_contrast() {
            return Some("HighContrast".to_variant());
        }
        Some(settings.value(key))
    }

    fn appearance(&self) -> Namespace {
        let color_scheme = match self
            .settings(INTERFACE)
            .map(|settings| settings.string("color-scheme"))
            .as_deref()
        {
            Some("prefer-dark") => 1u32,
            Some("prefer-light") => 2,
            _ => 0,
        };
        let accent = self
            .accent
            .get()
            .map(|color| (ACCENT_COLOR.to_owned(), accent::variant(color)));
        HashMap::from([
            ("color-scheme".to_owned(), color_scheme.to_variant()),
            (
                "contrast".to_owned(),
                u32::from(self.high_contrast()).to_variant(),
            ),
            (
                "reduced-motion".to_owned(),
                u32::from(self.reduced_motion()).to_variant(),
            ),
        ])
        .into_iter()
        .chain(accent)
        .collect()
    }

    fn fontconfig(&self) -> Namespace {
        HashMap::from([(SERIAL.to_owned(), self.fontconfig_serial.get().to_variant())])
    }

    fn reduced_motion(&self) -> bool {
        let animations = self
            .settings(INTERFACE)
            .is_none_or(|settings| settings.boolean("enable-animations"));
        let reduce = self
            .settings(A11Y_INTERFACE)
            .is_some_and(|settings| settings.string("reduced-motion") == "reduce");
        !animations || reduce
    }

    fn high_contrast(&self) -> bool {
        self.settings(A11Y_INTERFACE)
            .is_some_and(|settings| settings.boolean("high-contrast"))
    }

    fn settings(&self, namespace: &str) -> Option<&gio::Settings> {
        self.schemas
            .iter()
            .find(|(id, _)| *id == namespace)
            .map(|(_, settings)| settings)
    }

    fn changed(&self, namespace: &str, key: &str) {
        self.emit_value(namespace, key);
        match (namespace, key) {
            (INTERFACE, "color-scheme") => self.emit_value(APPEARANCE, "color-scheme"),
            (INTERFACE, "enable-animations") | (A11Y_INTERFACE, "reduced-motion") => {
                self.emit_value(APPEARANCE, "reduced-motion")
            }
            (A11Y_INTERFACE, "high-contrast") => {
                self.emit_value(APPEARANCE, "contrast");
                self.emit_value(INTERFACE, "gtk-theme");
            }
            _ => {}
        }
    }

    fn emit_value(&self, namespace: &str, key: &str) {
        let Some(value) = self.value(namespace, key) else {
            return;
        };
        if let Err(error) = self.connection.emit_signal(
            None,
            PATH,
            SETTINGS,
            "SettingChanged",
            Some(&(namespace, key, value).to_variant()),
        ) {
            eprintln!("Couldn't announce {namespace} {key}: {error}");
        }
    }
}
