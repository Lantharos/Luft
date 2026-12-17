use std::collections::HashMap;
use std::io::ErrorKind;
use std::os::fd::{AsFd, OwnedFd};

use kestrel_protocols::display_power::client::kestrel_display_power_manager_v1::KestrelDisplayPowerManagerV1;
use kestrel_protocols::display_power::client::kestrel_display_power_v1::{
    KestrelDisplayPowerV1, Mode,
};
use tokio::io::unix::AsyncFd;
use wayland_client::backend::WaylandError;
use wayland_client::globals::{GlobalListContents, registry_queue_init};
use wayland_client::protocol::{wl_output, wl_registry, wl_seat};
use wayland_client::{Connection, Dispatch, EventQueue, Proxy, QueueHandle, delegate_noop};
use wayland_protocols::ext::idle_notify::v1::client::{
    ext_idle_notification_v1::{self, ExtIdleNotificationV1},
    ext_idle_notifier_v1::ExtIdleNotifierV1,
};

use super::idle::Schedule;

type Error = Box<dyn std::error::Error + Send + Sync>;

#[derive(Clone, Copy)]
pub enum Event {
    Warning,
    Sleep,
    Activity,
    Displays,
}

pub struct Watches {
    queue: EventQueue<State>,
    socket: AsyncFd<OwnedFd>,
    state: State,
    notifier: ExtIdleNotifierV1,
    seat: wl_seat::WlSeat,
    power: KestrelDisplayPowerV1,
    timers: Vec<ExtIdleNotificationV1>,
}

impl Watches {
    pub fn connect() -> Result<Self, Error> {
        let connection = Connection::connect_to_env()?;
        let (globals, queue) = registry_queue_init::<State>(&connection)?;
        let handle = queue.handle();
        let mut state = State::default();
        for global in globals.contents().clone_list() {
            if global.interface == wl_output::WlOutput::interface().name {
                state.add_output(globals.registry(), global.name, &handle);
            }
        }
        let manager: KestrelDisplayPowerManagerV1 = globals.bind(&handle, 1..=1, ())?;
        Ok(Self {
            socket: unsafe { AsyncFd::register(queue.as_fd().try_clone_to_owned()?)? },
            notifier: globals.bind(&handle, 1..=1, ())?,
            seat: globals.bind(&handle, 1..=1, ())?,
            power: manager.get_power(&handle, ()),
            queue,
            state,
            timers: Vec::new(),
        })
    }

    pub fn configure(&mut self, schedule: Schedule) {
        for timer in self.timers.drain(..) {
            timer.destroy();
        }
        self.state.idle = None;
        for (event, delay) in [
            (Event::Warning, schedule.warn),
            (Event::Sleep, schedule.act),
        ] {
            if delay != 0 {
                self.timers.push(self.notifier.get_idle_notification(
                    delay.saturating_mul(1000),
                    &self.seat,
                    &self.queue.handle(),
                    event,
                ));
            }
        }
    }

    pub fn blank(&self) {
        self.power.set_mode(Mode::Off);
    }

    pub fn external_monitor(&self) -> bool {
        self.state.outputs.values().any(|(_, external)| *external)
    }

    pub async fn next(&mut self) -> Result<Event, Error> {
        loop {
            self.queue.dispatch_pending(&mut self.state)?;
            while let Err(error) = self.queue.flush() {
                if !would_block(&error) {
                    return Err(error.into());
                }
                self.socket.writable().await?.clear_ready();
            }
            if std::mem::take(&mut self.state.displays_changed) {
                return Ok(Event::Displays);
            }
            if let Some(event) = self.state.idle.take() {
                return Ok(event);
            }
            if let Some(guard) = self.queue.prepare_read() {
                let mut ready = self.socket.readable().await?;
                match guard.read() {
                    Ok(_) => {}
                    Err(error) if would_block(&error) => ready.clear_ready(),
                    Err(error) => return Err(error.into()),
                }
            }
        }
    }
}

fn would_block(error: &WaylandError) -> bool {
    matches!(error, WaylandError::Io(e) if e.kind() == ErrorKind::WouldBlock)
}

#[derive(Default)]
struct State {
    idle: Option<Event>,
    outputs: HashMap<u32, (wl_output::WlOutput, bool)>,
    displays_changed: bool,
}

impl State {
    fn add_output(
        &mut self,
        registry: &wl_registry::WlRegistry,
        name: u32,
        handle: &QueueHandle<Self>,
    ) {
        self.outputs
            .insert(name, (registry.bind(name, 4, handle, name), false));
    }
}

impl Dispatch<wl_registry::WlRegistry, GlobalListContents> for State {
    fn event(
        state: &mut Self,
        registry: &wl_registry::WlRegistry,
        event: wl_registry::Event,
        _: &GlobalListContents,
        _: &Connection,
        handle: &QueueHandle<Self>,
    ) {
        match event {
            wl_registry::Event::Global {
                name, interface, ..
            } if interface == wl_output::WlOutput::interface().name => {
                state.add_output(registry, name, handle);
            }
            wl_registry::Event::GlobalRemove { name } => {
                if let Some((output, _)) = state.outputs.remove(&name) {
                    output.release();
                    state.displays_changed = true;
                }
            }
            _ => {}
        }
    }
}

impl Dispatch<wl_output::WlOutput, u32> for State {
    fn event(
        state: &mut Self,
        _: &wl_output::WlOutput,
        event: wl_output::Event,
        id: &u32,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let wl_output::Event::Name { name } = event
            && let Some((_, external)) = state.outputs.get_mut(id)
        {
            *external = !["eDP", "LVDS", "DSI"]
                .iter()
                .any(|panel| name.starts_with(panel));
            state.displays_changed = true;
        }
    }
}

impl Dispatch<ExtIdleNotificationV1, Event> for State {
    fn event(
        state: &mut Self,
        timer: &ExtIdleNotificationV1,
        event: ext_idle_notification_v1::Event,
        &watch: &Event,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if !timer.is_alive() {
            return;
        }
        match event {
            ext_idle_notification_v1::Event::Idled => state.idle = Some(watch),
            ext_idle_notification_v1::Event::Resumed => state.idle = Some(Event::Activity),
            _ => {}
        }
    }
}

delegate_noop!(State: ignore wl_seat::WlSeat);
delegate_noop!(State: ignore ExtIdleNotifierV1);
delegate_noop!(State: ignore KestrelDisplayPowerManagerV1);
delegate_noop!(State: ignore KestrelDisplayPowerV1);
