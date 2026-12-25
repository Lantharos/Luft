pub mod corners;
pub mod keyboard;
pub mod lines;
pub mod motion;
pub mod palette;
pub mod posture;
pub mod typography;

use std::collections::HashMap;

use futures_util::StreamExt;
use sabine::SabineWindow;
use zbus::{OwnedVariant, Proxy};

use crate::bridge::events::Events;
use crate::dbus;

pub fn declare_appearance(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&palette::PALETTE_CHANGED)
        .bridge_event(&typography::TYPOGRAPHY_CHANGED)
        .bridge_event(&motion::MOTION_CHANGED)
        .bridge_event(&corners::CORNERS_CHANGED)
        .bridge_event(&lines::LINES_CHANGED)
        .bridge_event(&posture::POSTURE_CHANGED)
        .bridge_event(&keyboard::KEYBOARD_CHANGED)
}

async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(
        dbus::session().await?,
        "org.freedesktop.portal.Desktop",
        "/org/freedesktop/portal/desktop",
        "org.freedesktop.portal.Settings",
    )
    .await
    .map_err(dbus::failed)
}

/// Every setting apps follow, read from the portal in one call.
#[derive(Default)]
pub struct Values(HashMap<String, HashMap<String, OwnedVariant>>);

impl Values {
    async fn read(proxy: &Proxy<'_>) -> Self {
        let namespaces = [
            "org.gnome.desktop.interface",
            "org.freedesktop.appearance",
            "com.lantharos.luft",
        ];
        Self(
            proxy
                .call("ReadAll", &(namespaces.as_slice(),))
                .await
                .unwrap_or_default(),
        )
    }

    pub async fn current() -> Self {
        match proxy().await {
            Ok(proxy) => Self::read(&proxy).await,
            Err(_) => Self::default(),
        }
    }

    fn get<T: TryFrom<OwnedVariant>>(&self, namespace: &str, key: &str) -> Option<T> {
        let value = self.0.get(namespace)?.get(key)?.try_clone().ok()?;
        T::try_from(value).ok()
    }
}

pub async fn watch(events: Events) {
    let Ok(proxy) = proxy().await else {
        return;
    };
    let Ok(mut signals) = proxy.receive_signal("SettingChanged").await else {
        return;
    };
    // The page read its settings before this subscribed, so a change in between reaches it here
    let values = Values::read(&proxy).await;
    let corners = corners::Corners::from(&values);
    events.set_square_corners(corners == corners::Corners::Square);
    events.emit(corners::CORNERS_CHANGED, corners);
    events.emit(lines::LINES_CHANGED, lines::Lines::from(&values));
    events.emit(posture::POSTURE_CHANGED, posture::Posture::from(&values));
    events.emit(keyboard::KEYBOARD_CHANGED, keyboard::attached(&values));
    while let Some(signal) = signals.next().await {
        let Ok((namespace, key, _)) = signal
            .body()
            .deserialize::<(String, String, OwnedVariant)>()
        else {
            continue;
        };
        if typography::changed(&namespace, &key) {
            let values = Values::read(&proxy).await;
            events.emit(
                typography::TYPOGRAPHY_CHANGED,
                typography::Typography::from(&values),
            );
        }
        if motion::changed(&namespace, &key) {
            let values = Values::read(&proxy).await;
            events.emit(motion::MOTION_CHANGED, motion::Motion::from(&values));
        }
        if corners::changed(&namespace, &key) {
            let corners = corners::Corners::from(&Values::read(&proxy).await);
            events.set_square_corners(corners == corners::Corners::Square);
            events.emit(corners::CORNERS_CHANGED, corners);
        }
        if lines::changed(&namespace, &key) {
            let values = Values::read(&proxy).await;
            events.emit(lines::LINES_CHANGED, lines::Lines::from(&values));
        }
        if posture::changed(&namespace, &key) {
            let values = Values::read(&proxy).await;
            events.emit(posture::POSTURE_CHANGED, posture::Posture::from(&values));
        }
        if keyboard::changed(&namespace, &key) {
            let values = Values::read(&proxy).await;
            events.emit(keyboard::KEYBOARD_CHANGED, keyboard::attached(&values));
        }
    }
}
