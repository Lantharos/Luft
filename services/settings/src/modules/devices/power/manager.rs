use std::sync::Arc;

use luft_i18n::t;
use tokio::sync::Mutex;
use zbus::Connection;
use zbus::object_server::InterfaceRef;

use super::battery::{Discharge, Reading};
use super::idle::{Action, Schedule};
use super::inhibitors::Inhibitors;
use super::keyboard::{self, Backlight, Keyboard};
use super::proxies::{self, BatteryDeviceProxy, ScreenSaverProxy, SessionManagerProxy};
use super::watches::{Event, Watches};
use crate::L10N;
use crate::shared::notify::{self, Notification, Sound, URGENCY_CRITICAL};
use crate::shared::settings::Schemas;
use crate::shared::system::LoginProxy;

pub const POWER: &str = "com.lantharos.luft.power";
pub const SESSION: &str = "org.gnome.desktop.session";
pub const SCREENSAVER: &str = "org.gnome.desktop.screensaver";
const IDLE_INHIBITED: u32 = 8;
const SUSPEND_INHIBITED: u32 = 4;
const FORCED_LOGOUT: u32 = 2;

pub struct Power {
    pub settings: Schemas,
    pub session: Connection,
    pub watches: Option<Watches>,
    pub session_active: bool,
    pub inhibited: u32,
    pub on_battery: bool,
    pub battery: Reading,
    pub discharge: Option<Discharge>,
    pub battery_device: BatteryDeviceProxy<'static>,
    pub lid_closed: bool,
    pub sleeping: bool,
    pub virtual_machine: bool,
    pub warn_before_sleeping: bool,
    pub schedule: Schedule,
    pub warning: u32,
    pub backlight: Option<Arc<Mutex<Backlight>>>,
    pub keyboard: Option<InterfaceRef<Keyboard>>,
    pub screensaver: ScreenSaverProxy<'static>,
    pub session_manager: SessionManagerProxy<'static>,
    pub login: LoginProxy<'static>,
    pub inhibitors: Inhibitors,
}

pub fn watch_inactivity() -> Option<Watches> {
    Watches::connect()
        .inspect_err(|error| eprintln!("Couldn't watch for inactivity: {error}"))
        .ok()
}

impl Power {
    fn sleep_action(&self) -> Action {
        let key = if self.on_battery {
            "sleep-inactive-battery-type"
        } else {
            "sleep-inactive-ac-type"
        };
        Action::named(&self.settings.get::<String>(POWER, key))
    }

    fn allows(&self, action: Action) -> bool {
        self.inhibited & action.inhibitors() == 0
    }

    pub async fn setting_changed(&mut self, schema: &str, key: &str) {
        match key {
            "power-saver-profile-on-low-battery" => self.hold_power_saver().await,
            "power-saver-battery-level" => self.power_saver_level_changed().await,
            _ if schema == SESSION || key.starts_with("sleep-inactive") => self.configure().await,
            _ => {}
        }
    }

    pub async fn configure(&mut self) {
        let action = self.sleep_action();
        let enabled = self.session_active
            && !self.sleeping
            && self.inhibited & IDLE_INHIBITED == 0
            && self.allows(action)
            && !(self.virtual_machine && action.sleeps())
            && action != Action::Nothing;
        let delay_key = if self.on_battery {
            "sleep-inactive-battery-timeout"
        } else {
            "sleep-inactive-ac-timeout"
        };
        let schedule = if enabled {
            Schedule::new(
                action,
                self.settings.get::<i32>(POWER, delay_key).max(0) as u32,
                self.warn_before_sleeping,
                self.settings.get(SESSION, "idle-delay"),
            )
        } else {
            Schedule::default()
        };
        if self.schedule == schedule {
            return;
        }
        self.schedule = schedule;
        self.withdraw_warning().await;
        if let Some(watches) = &mut self.watches {
            watches.configure(schedule);
        }
    }

    pub async fn watch_fired(&mut self, event: Event) {
        match event {
            Event::Warning => self.warn_about_sleep().await,
            Event::Activity => self.withdraw_warning().await,
            Event::Sleep => {
                self.withdraw_warning().await;
                self.act(self.schedule.action).await;
            }
            Event::Displays => self.inhibitors.sync_lid().await,
        }
    }

    /// Watches for inactivity again, on the compositor that just started.
    pub async fn reconnect(&mut self) {
        self.watches = watch_inactivity();
        self.withdraw_warning().await;
        self.schedule = Schedule::default();
        self.configure().await;
        self.inhibitors.sync_lid().await;
    }

    pub fn external_monitor(&self) -> bool {
        self.watches.as_ref().is_some_and(Watches::external_monitor)
    }

    pub async fn backlight_changed_by_hardware(
        &mut self,
        signal: proxies::BrightnessChangedWithSource,
    ) {
        let (Ok(args), Some(backlight), Some(keyboard)) =
            (signal.args(), &self.backlight, &self.keyboard)
        else {
            return;
        };
        let changed = backlight.lock().await.follow(args.value);
        if changed {
            keyboard::announce(keyboard, &args.source).await;
        }
    }

    pub async fn act(&mut self, action: Action) {
        let acted = match action {
            Action::Blank => {
                if let Some(watches) = &self.watches {
                    watches.blank();
                }
                Ok(())
            }
            Action::Suspend => self.login.suspend(false).await,
            Action::Shutdown => self.login.power_off(false).await,
            Action::Interactive => self.session_manager.shutdown().await,
            Action::Logout => self.session_manager.logout(FORCED_LOGOUT).await,
            Action::Nothing => Ok(()),
        };
        if let Err(error) = acted {
            eprintln!("Couldn't act on inactivity: {error}");
        }
    }

    pub async fn lid_closed_action(&self) {
        if !self.session_active
            || self.external_monitor()
            || self.inhibited & SUSPEND_INHIBITED == 0
        {
            return;
        }
        if self.settings.get(SCREENSAVER, "lock-enabled") {
            if let Err(error) = self.screensaver.lock().await {
                eprintln!("Couldn't lock the screen: {error}");
            }
        } else if let Some(watches) = &self.watches {
            watches.blank();
        }
    }

    pub async fn warn_about_sleep(&mut self) {
        let (summary, body) = match self.schedule.action {
            Action::Logout => (t!(L10N, "idle-sign-out-title"), t!(L10N, "idle-sign-out")),
            _ => (t!(L10N, "idle-sleep-title"), t!(L10N, "idle-sleep")),
        };
        let shown = Notification {
            app: "Power",
            icon: "system-suspend-symbolic",
            summary: &summary,
            body: &body,
            actions: &[],
            urgency: URGENCY_CRITICAL,
            transient: false,
            sound: Sound::Usual,
            shows_when_locked: false,
        }
        .show(&self.session, self.warning)
        .await;
        match shown {
            Ok(id) => self.warning = id,
            Err(error) => eprintln!("Couldn't warn about suspending: {error}"),
        }
    }

    pub async fn withdraw_warning(&mut self) {
        if self.warning != 0 {
            notify::close(&self.session, self.warning).await;
            self.warning = 0;
        }
    }
}
