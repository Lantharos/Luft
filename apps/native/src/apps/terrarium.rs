use adler::shell::Role;
use luft_i18n::Localizer;

use crate::{App, run, run_independent};

#[path = "../../../system/terrarium/adler/backend/mod.rs"]
mod backend;

const SLUG: &str = "terrarium";
const SIZE: (u32, u32) = (1120, 640);

pub fn main() -> Result<(), adler::shell::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::TERRARIUM];
    let app = App {
        slug: SLUG,
        title: "Terrarium".into(),
        catalogs: CATALOGS,
    };
    let interface = adler::shell::interface!("terrarium");
    if let Some(backend::Alone { id, name }) = backend::alone() {
        let role = Role::Toplevel {
            title: name,
            min_size: (0, 0),
            tag: None,
            app_id: format!("com.lantharos.{SLUG}"),
        };
        let token = std::env::var("XDG_ACTIVATION_TOKEN").ok();
        return run_independent(app, Some(role), SIZE, interface, move |out| {
            if token.is_some() {
                out.present(token);
            }
            backend::start(out, Some(id))
        });
    }
    run(
        app,
        SIZE,
        interface,
        Vec::new(),
        |out, _| backend::start(out, None),
        |_, _| {},
    )
}
