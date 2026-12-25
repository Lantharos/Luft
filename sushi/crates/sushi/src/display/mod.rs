mod boot;
mod card;
pub mod drivers;
mod identity;
mod modes;
mod output;
pub mod uevent;

use std::io;
use std::path::{Path, PathBuf};

use drm::Device;
use drm::control::{Device as ControlDevice, Mode, ResourceHandles, connector, crtc};
use sushi_scene::Rect;
use sushi_scene::tiny_skia::Pixmap;

pub use boot::firmware_screen;
pub use card::Card;
pub use modes::ModeHints;
pub use output::Output;

pub struct Display {
    card: Card,
    outputs: Vec<Output>,
}

struct Planned {
    connector: connector::Handle,
    crtc: crtc::Handle,
    mode: Mode,
    waking: Option<Mode>,
    inherited: Option<Mode>,
    internal: bool,
}

fn is_hdmi(interface: connector::Interface) -> bool {
    matches!(
        interface,
        connector::Interface::HDMIA | connector::Interface::HDMIB
    )
}

const DRIVERS_READING_BACK_THE_FIRMWARE_PICTURE: [&str; 2] = ["i915", "xe"];
const DRIVERS_SILENTLY_KEEPING_THE_FIRMWARE_PICTURE_ON_PANELS: [&str; 1] = ["amdgpu"];

fn is_internal(interface: connector::Interface) -> bool {
    matches!(
        interface,
        connector::Interface::EmbeddedDisplayPort
            | connector::Interface::LVDS
            | connector::Interface::DSI
    )
}

fn same_timing(a: &Mode, b: &Mode) -> bool {
    a.clock() == b.clock()
        && a.size() == b.size()
        && a.hsync() == b.hsync()
        && a.vsync() == b.vsync()
        && a.hskew() == b.hskew()
        && a.vscan() == b.vscan()
        && a.flags() == b.flags()
}

fn shown_mode(card: &Card, crtc: crtc::Handle) -> Option<Mode> {
    card.get_crtc(crtc)
        .ok()
        .filter(|info| info.framebuffer().is_some())
        .and_then(|info| info.mode())
}

fn plan(card: &Card, hints: &ModeHints) -> io::Result<Vec<Planned>> {
    let resources = card.resource_handles()?;
    let connected: Vec<connector::Info> = resources
        .connectors()
        .iter()
        .filter_map(|handle| card.get_connector(*handle, true).ok())
        .filter(|info| info.state() == connector::State::Connected && !info.modes().is_empty())
        .collect();
    let identities: Vec<String> = connected.iter().map(|info| card.identity(info)).collect();
    let set = modes::monitor_set(&identities);
    let mut plan: Vec<Planned> = Vec::new();
    let mut lit = connected.len();
    for (info, identity) in connected.iter().zip(&identities) {
        if lit > 1 && hints.is_off(&set, identity) {
            lit -= 1;
            continue;
        }
        let taken: Vec<crtc::Handle> = plan.iter().map(|planned| planned.crtc).collect();
        let crtc = pick_crtc(card, &resources, info, &taken);
        let mode = hints.choose(&set, identity, info.modes());
        if let (Some(crtc), Some(mode)) = (crtc, mode) {
            plan.push(Planned {
                connector: info.handle(),
                crtc,
                mode,
                waking: is_hdmi(info.interface())
                    .then(|| modes::hdmi_wake_mode(&mode, info.modes()))
                    .flatten(),
                inherited: shown_mode(card, crtc),
                internal: is_internal(info.interface()),
            });
        }
    }
    if plan.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "no connected display",
        ));
    }
    Ok(plan)
}

pub fn cards() -> Vec<PathBuf> {
    let mut cards: Vec<PathBuf> = std::fs::read_dir("/dev/dri")
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("card"))
        })
        .collect();
    cards.sort();
    cards
}

fn pick_crtc(
    card: &Card,
    resources: &ResourceHandles,
    info: &connector::Info,
    taken: &[crtc::Handle],
) -> Option<crtc::Handle> {
    let current = info
        .current_encoder()
        .and_then(|encoder| card.get_encoder(encoder).ok())
        .and_then(|encoder| encoder.crtc())
        .filter(|crtc| !taken.contains(crtc));
    current.or_else(|| {
        info.encoders()
            .iter()
            .filter_map(|encoder| card.get_encoder(*encoder).ok())
            .flat_map(|encoder| resources.filter_crtcs(encoder.possible_crtcs()))
            .find(|crtc| !taken.contains(crtc))
    })
}

impl Display {
    pub fn find(hints: &ModeHints) -> Result<Self, Option<Card>> {
        let mut candidates: Vec<Card> = cards()
            .iter()
            .filter_map(|path| Card::open(path).ok())
            .collect();
        candidates.sort_by_key(|card| !card.is_boot_display());
        let mut busy = None;
        for card in candidates {
            match Self::take(card, hints) {
                Ok(display) => return Ok(display),
                Err(card) => busy = busy.or(card),
            }
        }
        Err(busy)
    }

    pub fn take(card: Card, hints: &ModeHints) -> Result<Self, Option<Card>> {
        match card.acquire_master_lock() {
            Ok(()) => {}
            Err(error) if error.raw_os_error() == Some(libc::EBUSY) => return Err(Some(card)),
            Err(_) => return Err(None),
        }
        let plan = plan(&card, hints).map_err(|_| None)?;
        Self::build(card, plan).map_err(|_| None)
    }

    fn build(card: Card, plan: Vec<Planned>) -> io::Result<Self> {
        let outputs = plan
            .into_iter()
            .map(|planned| {
                Output::create(&card, planned.connector, planned.crtc, planned.mode).map(|output| {
                    output
                        .waking_in(planned.waking)
                        .inheriting(planned.inherited, planned.internal)
                })
            })
            .collect::<io::Result<Vec<_>>>()?;
        Ok(Self { card, outputs })
    }

    /// Whether the driver still shows the picture the firmware left on screen, and the planned modes keep it.
    pub fn keeps_firmware_picture(&self) -> bool {
        let driver = self.card.driver().unwrap_or_default();
        if DRIVERS_READING_BACK_THE_FIRMWARE_PICTURE.contains(&driver.as_str()) {
            return self.outputs.iter().all(|output| {
                output
                    .inherited
                    .is_some_and(|inherited| same_timing(&inherited, &output.first_mode()))
            });
        }
        let framebuffer = boot::framebuffer();
        DRIVERS_SILENTLY_KEEPING_THE_FIRMWARE_PICTURE_ON_PANELS.contains(&driver.as_str())
            && self.outputs.iter().all(|output| {
                output.internal && output.inherited.is_none() && Some(output.size()) == framebuffer
            })
    }

    pub fn refresh(self, hints: &ModeHints) -> io::Result<(Self, bool)> {
        let plan = plan(&self.card, hints)?;
        let unchanged = plan.len() == self.outputs.len()
            && plan.iter().zip(&self.outputs).all(|(planned, output)| {
                planned.connector == output.connector && planned.mode == output.mode
            });
        if unchanged {
            return Ok((self, false));
        }
        Ok((Self::build(self.into_card(), plan)?, true))
    }

    pub fn path(&self) -> &Path {
        self.card.path()
    }

    pub fn card(&self) -> &Card {
        &self.card
    }

    pub fn sizes(&self) -> Vec<(u32, u32)> {
        self.outputs.iter().map(Output::size).collect()
    }

    pub fn show(&self) -> io::Result<()> {
        self.outputs
            .iter()
            .try_for_each(|output| output.show(&self.card))
    }

    pub fn is_waking(&self) -> bool {
        self.outputs.iter().any(Output::is_waking)
    }

    pub fn finish_waking(&mut self) -> io::Result<()> {
        self.outputs
            .iter_mut()
            .try_for_each(|output| output.finish_waking(&self.card))
    }

    pub fn blit(&mut self, output: usize, area: Rect, pixmap: &Pixmap) {
        self.outputs[output].blit(&self.card, area, pixmap);
    }

    pub fn release_master(&self) {
        let _ = self.card.release_master_lock();
    }

    pub fn replaced(&self) -> bool {
        self.outputs
            .iter()
            .all(|output| !output.is_on_screen(&self.card))
    }

    pub fn into_card(self) -> Card {
        for output in self.outputs {
            output.release(&self.card);
        }
        self.card
    }
}
