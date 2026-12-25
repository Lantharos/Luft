use std::cell::RefCell;
use std::collections::HashMap;
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::net::UnixStream;
use std::rc::{Rc, Weak};
use std::time::Instant;

use gio::glib;
use gio::prelude::SocketExtManual;
use reis::PendingRequestResult;
use reis::ei::{self, button::ButtonState, handshake::ContextType, keyboard::KeyState};
use reis::enumflags2::BitFlags;
use reis::event::{Device, DeviceCapability, EiEvent, EiEventConverter};
use reis::handshake::EiHandshaker;

use super::keys::{Keys, Press};

const NAME: &str = "luft-portal";
const DISCRETE_STEP: i32 = 120;

enum Phase {
    Greeting(EiHandshaker<'static>),
    Talking(Box<EiEventConverter>),
    Gone,
}

struct Inner {
    context: ei::Context,
    phase: Phase,
    devices: Vec<Device>,
    sequence: u32,
    keys: Option<Keys>,
    pressed: HashMap<u32, Press>,
    touches: HashMap<u32, Device>,
    started: Instant,
}

pub struct Input {
    inner: Rc<RefCell<Inner>>,
    watch: glib::Source,
}

impl Input {
    pub fn connect(socket: OwnedFd) -> anyhow::Result<Self> {
        let watched = gio::Socket::from_fd(socket.as_fd().try_clone_to_owned()?)?;
        let context = ei::Context::new(UnixStream::from(socket))?;
        let inner = Rc::new(RefCell::new(Inner {
            context,
            phase: Phase::Greeting(EiHandshaker::new(NAME, ContextType::Sender)),
            devices: Vec::new(),
            sequence: 0,
            keys: None,
            pressed: HashMap::new(),
            touches: HashMap::new(),
            started: Instant::now(),
        }));
        let reader: Weak<RefCell<Inner>> = Rc::downgrade(&inner);
        let watch = SocketExtManual::create_source(
            &watched,
            glib::IOCondition::IN | glib::IOCondition::HUP,
            gio::Cancellable::NONE,
            None,
            glib::Priority::DEFAULT,
            move |_, _| match reader.upgrade() {
                Some(inner) if inner.borrow_mut().read() => glib::ControlFlow::Continue,
                _ => glib::ControlFlow::Break,
            },
        );
        watch.attach(None);
        Ok(Self { inner, watch })
    }

    pub fn motion(&self, dx: f64, dy: f64) {
        self.send(DeviceCapability::Pointer, None, |device| {
            device
                .interface::<ei::Pointer>()?
                .motion_relative(dx as f32, dy as f32);
            Some(())
        });
    }

    pub fn motion_absolute(&self, mapping: &str, x: f64, y: f64) {
        self.send(DeviceCapability::PointerAbsolute, Some(mapping), |device| {
            device
                .interface::<ei::PointerAbsolute>()?
                .motion_absolute(x as f32, y as f32);
            Some(())
        });
    }

    pub fn button(&self, button: u32, pressed: bool) {
        let state = if pressed {
            ButtonState::Press
        } else {
            ButtonState::Released
        };
        self.send(DeviceCapability::Button, None, |device| {
            device.interface::<ei::Button>()?.button(button, state);
            Some(())
        });
    }

    pub fn axis(&self, dx: f64, dy: f64, finish: bool) {
        self.send(DeviceCapability::Scroll, None, |device| {
            let scroll = device.interface::<ei::Scroll>()?;
            scroll.scroll(dx as f32, dy as f32);
            if finish {
                scroll.scroll_stop(1, 1, 0);
            }
            Some(())
        });
    }

    pub fn axis_discrete(&self, horizontal: bool, steps: i32) {
        let (x, y) = if horizontal { (steps, 0) } else { (0, steps) };
        self.send(DeviceCapability::Scroll, None, |device| {
            device.interface::<ei::Scroll>()?.scroll_discrete(
                x.saturating_mul(DISCRETE_STEP),
                y.saturating_mul(DISCRETE_STEP),
            );
            Some(())
        });
    }

    pub fn key(&self, key: u32, pressed: bool) {
        let state = if pressed {
            KeyState::Press
        } else {
            KeyState::Released
        };
        self.send(DeviceCapability::Keyboard, None, |device| {
            device.interface::<ei::Keyboard>()?.key(key, state);
            Some(())
        });
    }

    pub fn keysym(&self, keysym: u32, pressed: bool) {
        if pressed {
            let press = self
                .inner
                .borrow()
                .keys
                .as_ref()
                .and_then(|keys| keys.press(keysym));
            let Some(press) = press else {
                return;
            };
            for &modifier in &press.holding {
                self.key(modifier, true);
            }
            self.key(press.key, true);
            self.inner.borrow_mut().pressed.insert(keysym, press);
        } else {
            let Some(press) = self.inner.borrow_mut().pressed.remove(&keysym) else {
                return;
            };
            self.key(press.key, false);
            for &modifier in press.holding.iter().rev() {
                self.key(modifier, false);
            }
        }
    }

    pub fn touch_down(&self, mapping: &str, slot: u32, x: f64, y: f64) {
        let device = self.send(DeviceCapability::Touch, Some(mapping), |device| {
            device
                .interface::<ei::Touchscreen>()?
                .down(slot, x as f32, y as f32);
            Some(())
        });
        if let Some(device) = device {
            self.inner.borrow_mut().touches.insert(slot, device);
        }
    }

    pub fn touch_motion(&self, mapping: &str, slot: u32, x: f64, y: f64) {
        self.send(DeviceCapability::Touch, Some(mapping), |device| {
            device
                .interface::<ei::Touchscreen>()?
                .motion(slot, x as f32, y as f32);
            Some(())
        });
    }

    pub fn touch_up(&self, slot: u32) {
        let Some(device) = self.inner.borrow_mut().touches.remove(&slot) else {
            return;
        };
        self.inner.borrow().emit(&device, |device| {
            device.interface::<ei::Touchscreen>()?.up(slot);
            Some(())
        });
    }

    fn send(
        &self,
        capability: DeviceCapability,
        mapping: Option<&str>,
        event: impl FnOnce(&Device) -> Option<()>,
    ) -> Option<Device> {
        let inner = self.inner.borrow();
        let device = inner
            .devices
            .iter()
            .find(|device| {
                device.has_capability(capability)
                    && mapping.is_none_or(|mapping| {
                        device
                            .regions()
                            .iter()
                            .any(|region| region.mapping_id.as_deref() == Some(mapping))
                    })
            })?
            .clone();
        inner.emit(&device, event);
        Some(device)
    }
}

impl Drop for Input {
    fn drop(&mut self) {
        self.watch.destroy();
    }
}

impl Inner {
    fn emit(&self, device: &Device, event: impl FnOnce(&Device) -> Option<()>) {
        let Phase::Talking(converter) = &self.phase else {
            return;
        };
        if event(device).is_none() {
            return;
        }
        let serial = converter.connection().serial();
        let micros = self.started.elapsed().as_micros() as u64;
        device.device().frame(serial, micros);
        let _ = converter.connection().flush();
    }

    fn read(&mut self) -> bool {
        if self.context.read().is_err() {
            self.phase = Phase::Gone;
            return false;
        }
        while let Some(pending) = self.context.pending_event() {
            let PendingRequestResult::Request(event) = pending else {
                continue;
            };
            match &mut self.phase {
                Phase::Greeting(handshaker) => match handshaker.handle_event(event) {
                    Ok(Some(greeted)) => {
                        self.phase =
                            Phase::Talking(Box::new(EiEventConverter::new(&self.context, greeted)));
                    }
                    Ok(None) => {}
                    Err(_) => self.phase = Phase::Gone,
                },
                Phase::Talking(converter) => {
                    if converter.handle_event(event).is_err() {
                        self.phase = Phase::Gone;
                    }
                }
                Phase::Gone => {}
            }
        }
        self.follow();
        let _ = self.context.flush();
        !matches!(self.phase, Phase::Gone)
    }

    fn follow(&mut self) {
        let mut happened = Vec::new();
        if let Phase::Talking(converter) = &mut self.phase {
            while let Some(event) = converter.next_event() {
                happened.push(event);
            }
        }
        for event in happened {
            match event {
                EiEvent::SeatAdded(added) => added.seat.bind_capabilities(BitFlags::all()),
                EiEvent::DeviceAdded(added) => {
                    if let Some(keymap) = added.device.keymap() {
                        self.keys = Keys::read(keymap);
                    }
                    self.devices.push(added.device);
                }
                EiEvent::KeyboardModifiers(modifiers) => {
                    if let Some(keys) = &mut self.keys {
                        keys.use_layout(modifiers.group);
                    }
                }
                EiEvent::DeviceResumed(resumed) => {
                    self.sequence += 1;
                    resumed
                        .device
                        .device()
                        .start_emulating(resumed.serial, self.sequence);
                }
                EiEvent::DeviceRemoved(removed) => {
                    self.devices.retain(|device| *device != removed.device);
                }
                EiEvent::Disconnected(_) => self.phase = Phase::Gone,
                _ => {}
            }
        }
    }
}
