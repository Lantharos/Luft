mod families;
mod gtk;
mod modules;

use std::path::PathBuf;

use zbus::object_server::InterfaceRef;

use crate::context::Context;
use crate::shared::settings::Schemas;
use crate::shared::watch::TreeWatch;
use gtk::GtkSettings;
use modules::GtkModule;

const INTERFACE: &str = "org.gnome.desktop.interface";

struct Sources {
    settings: Schemas,
    modules: Vec<GtkModule>,
    fonts_changed: i64,
}

impl Sources {
    fn gtk(&self) -> GtkSettings {
        GtkSettings {
            fontconfig_timestamp: self.fonts_changed,
            modules: modules::enabled(&self.modules, &self.settings),
            enable_animations: self.settings.get(INTERFACE, "enable-animations"),
        }
    }
}

pub async fn start(context: &Context) -> zbus::Result<()> {
    let modules = modules::installed();
    let mut schemas = vec![INTERFACE];
    schemas.extend(modules.iter().filter_map(GtkModule::schema));
    schemas.sort_unstable();
    schemas.dedup();
    let settings = context.settings.watch(&schemas).await;
    let session = &context.session;
    let mut sources = Sources {
        settings,
        modules,
        fonts_changed: 0,
    };
    let server = session.object_server();
    server.at(gtk::PATH, sources.gtk()).await?;
    session.request_name(gtk::NAME).await?;
    let gtk = server.interface::<_, GtkSettings>(gtk::PATH).await?;
    let mut fonts = TreeWatch::new(font_directories())?;
    write_families(&sources.settings);
    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = sources.settings.changed() => if write_families(&sources.settings) {
                    sources.fonts_changed = glib::real_time();
                },
                () = fonts.changed() => sources.fonts_changed = glib::real_time(),
            }
            publish(&gtk, sources.gtk()).await;
        }
    });
    Ok(())
}

async fn publish(interface: &InterfaceRef<GtkSettings>, next: GtkSettings) {
    let emitter = interface.signal_emitter();
    let mut current = interface.get_mut().await;
    let timestamp = current.fontconfig_timestamp != next.fontconfig_timestamp;
    let modules = current.modules != next.modules;
    let animations = current.enable_animations != next.enable_animations;
    *current = next;
    let emitted = async {
        if timestamp {
            current.fontconfig_timestamp_changed(emitter).await?;
        }
        if modules {
            current.modules_changed(emitter).await?;
        }
        if animations {
            current.enable_animations_changed(emitter).await?;
        }
        zbus::Result::Ok(())
    };
    if let Err(error) = emitted.await {
        eprintln!("Couldn't announce GTK settings: {error}");
    }
}

fn write_families(settings: &Schemas) -> bool {
    families::write(settings).unwrap_or_else(|error| {
        eprintln!("Couldn't point the generic font families at the desktop fonts: {error}");
        false
    })
}

fn font_directories() -> Vec<PathBuf> {
    let mut directories = vec![
        glib::user_data_dir().join("fonts"),
        glib::home_dir().join(".fonts"),
    ];
    directories.extend(
        glib::system_data_dirs()
            .into_iter()
            .map(|directory| directory.join("fonts")),
    );
    directories
}
