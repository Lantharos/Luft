use super::{
    card::Card,
    model::{App, Device, State, scaled},
};
use crate::Sender;
use libpulse_binding::callbacks::ListResult;
use libpulse_binding::context::introspect::{CardInfo, SinkInfo, SinkInputInfo, SourceInfo};
use libpulse_binding::context::{
    Context,
    subscribe::{Facility, InterestMaskSet, Operation},
};
use libpulse_binding::volume::ChannelVolumes;
use serde::Deserialize;
use settings_lib::{Meters, SoundDirection};
use std::cell::{Cell, RefCell};
use std::rc::Rc;

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    Output,
    Input,
    App,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
pub enum Command {
    Meter {
        enabled: bool,
    },
    Default {
        target: Target,
        name: String,
    },
    Volume {
        target: Target,
        index: u32,
        volume: f64,
    },
    Mute {
        target: Target,
        index: u32,
        muted: bool,
    },
    Port {
        target: Target,
        index: u32,
        name: String,
    },
    Profile {
        index: u32,
        name: String,
    },
    Balance {
        index: u32,
        balance: f32,
    },
    Output {
        index: u32,
        output: u32,
    },
}

#[derive(Clone)]
pub struct Mixer {
    client: Rc<RefCell<Context>>,
    state: Rc<RefCell<State>>,
    loading: Rc<Cell<usize>>,
    meters: Rc<RefCell<Option<Meters>>>,
    out: Sender,
}

impl Mixer {
    pub fn new(client: Rc<RefCell<Context>>, out: Sender) -> Self {
        Self {
            client,
            state: Rc::default(),
            loading: Rc::new(Cell::new(5)),
            meters: Rc::default(),
            out,
        }
    }
    pub fn start(&self) {
        let mixer = self.clone();
        let mut client = self.client.borrow_mut();
        client.set_subscribe_callback(Some(Box::new(move |facility, operation, index| {
            if let (Some(facility), Some(operation)) = (facility, operation) {
                mixer.read(facility, Some(index), operation == Operation::Removed);
            }
        })));
        client.subscribe(
            InterestMaskSet::SINK
                | InterestMaskSet::SOURCE
                | InterestMaskSet::SINK_INPUT
                | InterestMaskSet::SERVER
                | InterestMaskSet::CARD,
            |_| {},
        );
        drop(client);
        for facility in [
            Facility::Sink,
            Facility::Source,
            Facility::SinkInput,
            Facility::Server,
            Facility::Card,
        ] {
            self.read(facility, None, false);
        }
    }

    fn publish(&self, initial: bool) {
        if initial {
            self.loading.set(self.loading.get() - 1);
            self.state.borrow_mut().ready = self.loading.get() == 0;
        }
        let state = self.state.borrow();
        if state.ready {
            self.out.send("settings.audio", &state.snapshot());
        }
    }

    fn sync_meter(&self) {
        let mut active = self.meters.borrow_mut();
        let Some(meters) = active.as_mut() else {
            return;
        };
        let state = self.state.borrow();
        let out = self.out.clone();
        meters.follow(
            Some((&state.default_output, &state.default_input)),
            move |direction, peak| {
                let topic = match direction {
                    SoundDirection::Input => "settings.level.input",
                    SoundDirection::Output => "settings.level.output",
                };
                out.send(topic, &[peak]);
            },
        );
    }

    fn read(&self, facility: Facility, index: Option<u32>, removed: bool) {
        let mixer = self.clone();
        let api = self.client.borrow().introspect();
        macro_rules! update {
            ($info:ident,$field:ident,$list:ident,$one:ident,$convert:expr) => {{
                if removed && let Some(index) = index {
                    if mixer.state.borrow_mut().$field.remove(&index).is_some() {
                        mixer.publish(false);
                    }
                    return;
                }
                let update = move |result: ListResult<&$info<'_>>| match result {
                    ListResult::Item(info) => {
                        let item = $convert(info);
                        let mut state = mixer.state.borrow_mut();
                        if let Some(item) = item {
                            state.$field.insert(info.index, item);
                        } else {
                            state.$field.remove(&info.index);
                        }
                    }
                    ListResult::End | ListResult::Error => mixer.publish(index.is_none()),
                };
                if let Some(index) = index {
                    api.$one(index, update);
                } else {
                    api.$list(update);
                }
            }};
        }
        match facility {
            Facility::Sink => update!(
                SinkInfo,
                outputs,
                get_sink_info_list,
                get_sink_info_by_index,
                |i| { Some(Device::from_sink(i)) }
            ),
            Facility::Source => update!(
                SourceInfo,
                inputs,
                get_source_info_list,
                get_source_info_by_index,
                Device::from_source
            ),
            Facility::SinkInput => update!(
                SinkInputInfo,
                apps,
                get_sink_input_info_list,
                get_sink_input_info,
                App::from_sink_input
            ),
            Facility::Card => update!(
                CardInfo,
                cards,
                get_card_info_list,
                get_card_info_by_index,
                |i| Some(Card::from_info(i))
            ),
            Facility::Server => {
                api.get_server_info(move |info| {
                    let mut state = mixer.state.borrow_mut();
                    state.default_output = info
                        .default_sink_name
                        .as_deref()
                        .unwrap_or_default()
                        .to_owned();
                    state.default_input = info
                        .default_source_name
                        .as_deref()
                        .unwrap_or_default()
                        .to_owned();
                    drop(state);
                    mixer.sync_meter();
                    mixer.publish(index.is_none());
                });
            }
            _ => (),
        }
    }

    fn volume(&self, target: Target, index: u32) -> Option<ChannelVolumes> {
        let state = self.state.borrow();
        match target {
            Target::Output => state.outputs.get(&index).map(|d| d.volume),
            Target::Input => state.inputs.get(&index).map(|d| d.volume),
            Target::App => state.apps.get(&index).map(|d| d.volume),
        }
    }

    pub fn handle(&self, command: Command) {
        if !self.state.borrow().ready {
            return;
        }
        let mut api = self.client.borrow().introspect();
        let out = self.out.clone();
        let done = move |ok: bool| out.send("settings.error", &!ok);
        let callback = Some(Box::new(done.clone()) as Box<dyn FnMut(bool)>);
        match command {
            Command::Meter { enabled } => {
                *self.meters.borrow_mut() = enabled.then(Meters::default);
                self.sync_meter();
            }
            Command::Default { target, name } => {
                match target {
                    Target::Output => self.client.borrow_mut().set_default_sink(&name, done),
                    Target::Input => self.client.borrow_mut().set_default_source(&name, done),
                    Target::App => return,
                };
            }
            Command::Volume {
                target,
                index,
                volume,
            } => {
                let Some(before) = self.volume(target, index) else {
                    return;
                };
                let maximum = if matches!(target, Target::Input) {
                    1.0
                } else {
                    1.5
                };
                let volume = scaled(&before, volume.clamp(0.0, maximum));
                match target {
                    Target::Output => api.set_sink_volume_by_index(index, &volume, callback),
                    Target::Input => api.set_source_volume_by_index(index, &volume, callback),
                    Target::App => api.set_sink_input_volume(index, &volume, callback),
                };
            }
            Command::Mute {
                target,
                index,
                muted,
            } => {
                match target {
                    Target::Output => api.set_sink_mute_by_index(index, muted, callback),
                    Target::Input => api.set_source_mute_by_index(index, muted, callback),
                    Target::App => api.set_sink_input_mute(index, muted, callback),
                };
            }
            Command::Port {
                target,
                index,
                name,
            } => {
                match target {
                    Target::Output => api.set_sink_port_by_index(index, &name, callback),
                    Target::Input => api.set_source_port_by_index(index, &name, callback),
                    Target::App => return,
                };
            }
            Command::Balance { index, balance } => {
                if let Some(device) = self.state.borrow().outputs.get(&index) {
                    let mut volume = device.volume;
                    volume.set_balance(&device.map, balance.clamp(-1.0, 1.0));
                    api.set_sink_volume_by_index(index, &volume, callback);
                }
            }
            Command::Profile { index, name } => {
                api.set_card_profile_by_index(index, &name, callback);
            }
            Command::Output { index, output } => {
                api.move_sink_input_by_index(index, output, callback);
            }
        }
    }
}
