use luft_app::dbus::service::get;
use luft_meet::regional::Keyboard;
use serde::Serialize;
use specta::Type;

use super::{LOCALE, TIME};

/// What the computer is already set to. A setting nobody made is left out.
#[derive(Serialize, Type)]
pub struct Standing {
    language: Option<String>,
    keyboard: Option<Keyboard>,
    zone: Option<String>,
}

fn first(list: &str) -> &str {
    list.split(',').next().unwrap_or_default()
}

pub async fn standing() -> Result<Standing, String> {
    let keyboard = LOCALE.read().await?.and_then(|properties| {
        let layouts: String = get(&properties, "X11Layout")?;
        let variants: String = get(&properties, "X11Variant")?;
        (!layouts.is_empty()).then(|| Keyboard {
            layout: first(&layouts).to_owned(),
            variant: first(&variants).to_owned(),
        })
    });
    let zone = TIME
        .read()
        .await?
        .and_then(|properties| get(&properties, "Timezone"));
    Ok(Standing {
        language: std::env::var("LANG").ok(),
        keyboard,
        zone,
    })
}
