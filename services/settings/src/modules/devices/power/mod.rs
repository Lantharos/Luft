mod battery;
mod discharge;
mod idle;
mod inhibitors;
mod keyboard;
mod manager;
pub mod proxies;
mod watches;

use std::sync::Arc;

use futures_util::StreamExt;
use tokio::sync::Mutex;
use zbus::fdo::DBusProxy;
use zbus::proxy::CacheProperties;

use crate::context::Context;
use crate::shared::notify::NotificationsProxy;
use crate::shared::remote::{Endpoint, RemoteProperty};
use crate::shared::system::{HostnameProxy, LoginProxy, SystemdProxy};
use battery::Reading;
use idle::Schedule;
use inhibitors::Inhibitors;
use keyboard::{Backlight, Keyboard};
use manager::{POWER, Power, SCREENSAVER, SESSION};
use proxies::{BatteryDeviceProxy, PowerProfilesProxy, ScreenSaverProxy, SessionManagerProxy};

const COMPOSITOR: &str = "com.lantharos.Kestrel";
const NO_WARNING_CHASSIS: [&str; 2] = ["tablet", "handset"];
const SESSION_MANAGER: Endpoint = Endpoint {
    service: "org.gnome.SessionManager",
    path: "/org/gnome/SessionManager",
    interface: "org.gnome.SessionManager",
};
const UPOWER: Endpoint = Endpoint {
    service: "org.freedesktop.UPower",
    path: "/org/freedesktop/UPower",
    interface: "org.freedesktop.UPower",
};
const BATTERY: Endpoint = Endpoint {
    service: "org.freedesktop.UPower",
    path: "/org/freedesktop/UPower/devices/DisplayDevice",
    interface: "org.freedesktop.UPower.Device",
};
const LOGIN: Endpoint = Endpoint {
    service: "org.freedesktop.login1",
    path: "/org/freedesktop/login1",
    interface: "org.freedesktop.login1.Manager",
};

pub async fn start(context: &Context) -> zbus::Result<()> {
    let settings = context.settings.watch(&[POWER, SESSION, SCREENSAVER]).await;
    let (session, system) = (&context.session, &context.system);
    let (
        mut session_active,
        mut inhibited,
        mut on_battery,
        mut percentage,
        mut time_to_empty,
        mut lid_closed,
    ) = tokio::try_join!(
        RemoteProperty::<bool>::new(session, &SESSION_MANAGER, "SessionIsActive"),
        RemoteProperty::<u32>::new(session, &SESSION_MANAGER, "InhibitedActions"),
        RemoteProperty::<bool>::new(system, &UPOWER, "OnBattery"),
        RemoteProperty::<f64>::new(system, &BATTERY, "Percentage"),
        RemoteProperty::<i64>::new(system, &BATTERY, "TimeToEmpty"),
        RemoteProperty::<bool>::new(system, &LOGIN, "LidClosed"),
    )?;
    let (active, actions, battery, charge, left, closed) = tokio::join!(
        session_active.get(),
        inhibited.get(),
        on_battery.get(),
        percentage.get(),
        time_to_empty.get(),
        lid_closed.get(),
    );

    let screensaver = ScreenSaverProxy::new(session).await?;
    let login = LoginProxy::new(system).await?;
    let chassis = HostnameProxy::new(system)
        .await?
        .chassis()
        .await
        .unwrap_or_default();
    let backlight = Backlight::connect(system)
        .await
        .map(|backlight| Arc::new(Mutex::new(backlight)));
    let server = session.object_server();
    let keyboard = match &backlight {
        Some(backlight) => {
            server
                .at(
                    keyboard::PATH,
                    Keyboard {
                        backlight: backlight.clone(),
                    },
                )
                .await?;
            Some(server.interface::<_, Keyboard>(keyboard::PATH).await?)
        }
        None => None,
    };
    session.request_name(keyboard::NAME).await?;

    let mut power = Power {
        settings,
        session: session.clone(),
        watches: manager::watch_inactivity(),
        session_active: active.unwrap_or(true),
        inhibited: actions.unwrap_or(0),
        on_battery: battery.unwrap_or(false),
        battery: Reading {
            percentage: charge.unwrap_or(100.0),
            time_to_empty: left.unwrap_or(0),
        },
        discharge: None,
        battery_device: BatteryDeviceProxy::builder(system)
            .cache_properties(CacheProperties::No)
            .build()
            .await?,
        lid_closed: closed.unwrap_or(false),
        sleeping: false,
        virtual_machine: SystemdProxy::new(system)
            .await?
            .virtualization()
            .await
            .is_ok_and(|kind| !kind.is_empty()),
        warn_before_sleeping: !NO_WARNING_CHASSIS.contains(&chassis.as_str()),
        schedule: Schedule::default(),
        warning: 0,
        backlight,
        keyboard,
        screensaver,
        session_manager: SessionManagerProxy::new(session).await?,
        login: login.clone(),
        inhibitors: Inhibitors::new(login.clone(), system.clone()),
    };
    let mut compositors = DBusProxy::new(session)
        .await?
        .receive_name_owner_changed_with_args(&[(0, COMPOSITOR)])
        .await?;
    let mut sleeps = login.receive_prepare_for_sleep().await?;
    let mut notification_actions = NotificationsProxy::new(session)
        .await?
        .receive_action_invoked()
        .await?;
    let mut released_profiles = PowerProfilesProxy::new(system)
        .await?
        .receive_profile_released()
        .await?;
    let mut hardware_keys = match &power.backlight {
        Some(backlight) => Some(
            backlight
                .lock()
                .await
                .proxy()
                .receive_brightness_changed_with_source()
                .await?,
        ),
        None => None,
    };

    power.inhibitors.sync_lid().await;
    power.battery_changed().await;
    power.configure().await;

    tokio::spawn(async move {
        loop {
            tokio::select! {
                (schema, key) = power.settings.changed() => power.setting_changed(schema, &key).await,
                event = async { power.watches.as_mut().expect("connected to Kestrel").next().await }, if power.watches.is_some() => {
                    match event {
                        Ok(event) => power.watch_fired(event).await,
                        Err(error) => {
                            eprintln!("Lost the connection to Kestrel: {error}");
                            power.watches = None;
                            power.withdraw_warning().await;
                            power.inhibitors.sync_lid().await;
                        }
                    }
                }
                Some(signal) = compositors.next() => {
                    if signal.args().is_ok_and(|args| args.new_owner.is_some()) {
                        power.reconnect().await;
                    }
                }
                active = session_active.changed() => {
                    power.session_active = active.unwrap_or(true);
                    power.inhibitors.sync_lid().await;
                    power.configure().await;
                }
                actions = inhibited.changed() => {
                    power.inhibited = actions.unwrap_or(0);
                    power.configure().await;
                }
                battery = on_battery.changed() => {
                    power.on_battery = battery.unwrap_or(false);
                    let (charge, left) = tokio::join!(percentage.get(), time_to_empty.get());
                    power.battery = Reading {
                        percentage: charge.unwrap_or(power.battery.percentage),
                        time_to_empty: left.unwrap_or(power.battery.time_to_empty),
                    };
                    power.configure().await;
                    power.battery_changed().await;
                }
                Some(charge) = percentage.changed() => {
                    power.battery.percentage = charge;
                    power.battery_changed().await;
                }
                Some(left) = time_to_empty.changed() => {
                    power.battery.time_to_empty = left;
                    power.battery_changed().await;
                }
                Some(signal) = notification_actions.next() => {
                    if let Ok(args) = signal.args() {
                        power.notification_action(args.id, &args.action_key).await;
                    }
                }
                Some(signal) = released_profiles.next() => {
                    if let Ok(args) = signal.args() {
                        power.power_saver_released(args.cookie).await;
                    }
                }
                closed = lid_closed.changed() => {
                    let closed = closed.unwrap_or(false);
                    if closed != power.lid_closed {
                        power.lid_closed = closed;
                        if closed {
                            power.lid_closed_action().await;
                        }
                    }
                }
                () = power.inhibitors.lid_check(), if power.inhibitors.lid_check_pending() => {
                    power.inhibitors.lid_check_due(power.external_monitor(), power.session_active);
                }
                Some(signal) = sleeps.next() => {
                    if let Ok(args) = signal.args() {
                        power.sleeping = args.start;
                        power.configure().await;
                    }
                }
                Some(signal) = async { hardware_keys.as_mut().expect("the keyboard backlight exists").next().await }, if hardware_keys.is_some() => {
                    power.backlight_changed_by_hardware(signal).await;
                }
            }
        }
    });
    Ok(())
}
