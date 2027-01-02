use std::cell::{Cell, RefCell};
use std::rc::Rc;

use adler::Type;
use libpulse_binding::callbacks::ListResult;
use libpulse_binding::context::introspect::{
    CardInfo, Introspector, SinkInfo, SinkInputInfo, SourceInfo,
};
use libpulse_binding::context::{
    Context,
    subscribe::{Facility, InterestMaskSet, Operation},
};
use libpulse_binding::volume::ChannelVolumes;
use serde::Deserialize;
use settings_lib::{Meters, SoundDirection};

use super::card::Card;
use super::model::{App, Device, State, scaled};
use super::{SOUND, SOUND_LEVEL, SoundLevel};

/// Something with a volume of its own.
#[derive(Deserialize, Type, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    Output,
    Input,
    App,
}

/// Hears whether the sound system did what it was asked.
pub type Done = Box<dyn FnMut(bool)>;

#[derive(Clone)]
pub struct Mixer {
    client: Rc<RefCell<Context>>,
    state: Rc<RefCell<State>>,
    loading: Rc<Cell<usize>>,
    meters: Rc<RefCell<Option<Meters>>>,
    out: adler::App,
}

impl Mixer {
    pub fn new(client: Rc<RefCell<Context>>, out: adler::App) -> Self {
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
            self.out.send(&SOUND, &Some(state.snapshot()));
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
                out.emit(&SOUND_LEVEL, SoundLevel { direction, peak });
            },
        );
    }

    fn read(&self, facility: Facility, index: Option<u32>, removed: bool) {
        let mixer = self.clone();
        let api = self.introspect();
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

    pub fn meter(&self, on: bool) {
        *self.meters.borrow_mut() = on.then(Meters::default);
        self.sync_meter();
    }

    pub fn use_device(&self, direction: SoundDirection, name: &str, done: Done) {
        let mut client = self.client.borrow_mut();
        match direction {
            SoundDirection::Output => client.set_default_sink(name, done),
            SoundDirection::Input => client.set_default_source(name, done),
        };
    }

    pub fn set_volume(&self, target: Target, index: u32, volume: f64, done: Done) {
        let Some(before) = self.volume(target, index) else {
            return;
        };
        let loudest = match target {
            Target::Input => 1.0,
            Target::Output | Target::App => 1.5,
        };
        let volume = scaled(&before, volume.clamp(0.0, loudest));
        let mut api = self.introspect();
        match target {
            Target::Output => api.set_sink_volume_by_index(index, &volume, Some(done)),
            Target::Input => api.set_source_volume_by_index(index, &volume, Some(done)),
            Target::App => api.set_sink_input_volume(index, &volume, Some(done)),
        };
    }

    pub fn set_muted(&self, target: Target, index: u32, muted: bool, done: Done) {
        let mut api = self.introspect();
        match target {
            Target::Output => api.set_sink_mute_by_index(index, muted, Some(done)),
            Target::Input => api.set_source_mute_by_index(index, muted, Some(done)),
            Target::App => api.set_sink_input_mute(index, muted, Some(done)),
        };
    }

    pub fn use_port(&self, direction: SoundDirection, index: u32, port: &str, done: Done) {
        let mut api = self.introspect();
        match direction {
            SoundDirection::Output => api.set_sink_port_by_index(index, port, Some(done)),
            SoundDirection::Input => api.set_source_port_by_index(index, port, Some(done)),
        };
    }

    pub fn set_balance(&self, output: u32, balance: f32, done: Done) {
        if let Some(device) = self.state.borrow().outputs.get(&output) {
            let mut volume = device.volume;
            volume.set_balance(&device.map, balance.clamp(-1.0, 1.0));
            self.introspect()
                .set_sink_volume_by_index(output, &volume, Some(done));
        }
    }

    pub fn use_profile(&self, card: u32, profile: &str, done: Done) {
        self.introspect()
            .set_card_profile_by_index(card, profile, Some(done));
    }

    pub fn move_app(&self, app: u32, output: u32, done: Done) {
        self.introspect()
            .move_sink_input_by_index(app, output, Some(done));
    }

    fn introspect(&self) -> Introspector {
        self.client.borrow().introspect()
    }
}
