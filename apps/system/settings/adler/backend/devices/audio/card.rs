use adler::Type;
use libpulse_binding::context::introspect::{CardInfo, SinkPortInfo, SourcePortInfo};
use libpulse_binding::def::PortAvailable;
use libpulse_binding::proplist::properties;
use serde::Serialize;

#[derive(Serialize, Type, Clone)]
pub struct Choice {
    name: String,
    description: String,
}

pub struct Card {
    description: String,
    profile: Option<String>,
    profiles: Vec<Choice>,
}

#[derive(Serialize, Type)]
pub struct SoundCard {
    index: u32,
    description: String,
    profile: Option<String>,
    profiles: Vec<Choice>,
}

#[derive(Serialize, Type, Clone)]
pub struct Port {
    #[serde(flatten)]
    choice: Choice,
    detected: bool,
}

pub struct Ports {
    pub active: Option<String>,
    pub choices: Vec<Port>,
}

impl Choice {
    fn new(name: Option<&str>, description: Option<&str>) -> Option<Self> {
        let name = name.filter(|name| !name.is_empty())?;
        Some(Self {
            name: name.to_owned(),
            description: description
                .filter(|description| !description.is_empty())
                .unwrap_or(name)
                .to_owned(),
        })
    }
}

impl Ports {
    fn collect<'p>(
        ports: impl Iterator<Item = (Option<&'p str>, Option<&'p str>, PortAvailable)>,
        active: Option<&str>,
    ) -> Self {
        Self {
            choices: ports
                .filter_map(|(name, description, available)| {
                    Some(Port {
                        choice: Choice::new(name, description)?,
                        detected: available != PortAvailable::No,
                    })
                })
                .collect(),
            active: active.map(str::to_owned),
        }
    }

    pub fn of_sink(ports: &[SinkPortInfo], active: Option<&SinkPortInfo>) -> Self {
        Self::collect(
            ports.iter().map(|port| {
                (
                    port.name.as_deref(),
                    port.description.as_deref(),
                    port.available,
                )
            }),
            active.and_then(|port| port.name.as_deref()),
        )
    }

    pub fn of_source(ports: &[SourcePortInfo], active: Option<&SourcePortInfo>) -> Self {
        Self::collect(
            ports.iter().map(|port| {
                (
                    port.name.as_deref(),
                    port.description.as_deref(),
                    port.available,
                )
            }),
            active.and_then(|port| port.name.as_deref()),
        )
    }
}

impl Card {
    pub fn from_info(info: &CardInfo) -> Self {
        let profile = info
            .active_profile
            .as_deref()
            .and_then(|profile| profile.name.as_deref());
        Self {
            description: info
                .proplist
                .get_str(properties::DEVICE_DESCRIPTION)
                .or_else(|| info.name.as_deref().map(str::to_owned))
                .unwrap_or_default(),
            profiles: info
                .profiles
                .iter()
                .filter(|option| option.available || option.name.as_deref() == profile)
                .filter_map(|option| {
                    Choice::new(option.name.as_deref(), option.description.as_deref())
                })
                .collect(),
            profile: profile.map(str::to_owned),
        }
    }

    pub fn selectable(&self) -> bool {
        self.profiles.len() > 1
    }

    pub fn view(&self, index: u32) -> SoundCard {
        SoundCard {
            index,
            description: self.description.clone(),
            profile: self.profile.clone(),
            profiles: self.profiles.clone(),
        }
    }
}
