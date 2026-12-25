use std::fs::OpenOptions;
use std::io::Read;
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use drm::control::{Mode, ModeFlags, ModeTypeFlags};

#[derive(Debug)]
struct Saved {
    set: String,
    identity: String,
    size: (u16, u16),
    rate: f64,
    enabled: bool,
}

/// How the login screen will arrange the displays, as Kestrel saved it.
#[derive(Debug, Default)]
pub struct ModeHints {
    saved: Vec<Saved>,
}

const LARGEST_ARRANGEMENT: u64 = 1 << 20;

fn saved(path: &Path) -> Option<String> {
    let file = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)
        .ok()?;
    let details = file.metadata().ok()?;
    if !details.is_file() || details.len() > LARGEST_ARRANGEMENT {
        return None;
    }
    let mut text = String::new();
    file.take(LARGEST_ARRANGEMENT)
        .read_to_string(&mut text)
        .ok()?;
    Some(text)
}

fn parse(line: &str) -> Option<Saved> {
    let fields: Vec<&str> = line.split('\t').collect();
    let [
        set,
        identity,
        _x,
        _y,
        _scale,
        width,
        height,
        refresh,
        _transform,
        enabled,
        ..,
    ] = fields[..]
    else {
        return None;
    };
    Some(Saved {
        set: set.to_owned(),
        identity: identity.to_owned(),
        size: (width.parse().ok()?, height.parse().ok()?),
        rate: refresh.parse::<f64>().ok()? / 1000.0,
        enabled: enabled != "0",
    })
}

/// The name Kestrel saves an arrangement of these monitors under.
pub fn monitor_set(identities: &[String]) -> String {
    let mut identities = identities.to_vec();
    identities.sort();
    identities.join(" + ")
}

impl ModeHints {
    pub fn load(path: &Path) -> Self {
        saved(path)
            .map(|text| Self::parse(&text))
            .unwrap_or_default()
    }

    pub fn is_empty(&self) -> bool {
        self.saved.is_empty()
    }

    pub fn only_size(&self) -> Option<(u32, u32)> {
        let mut sizes = self
            .saved
            .iter()
            .map(|saved| (u32::from(saved.size.0), u32::from(saved.size.1)));
        let first = sizes.next()?;
        sizes.all(|size| size == first).then_some(first)
    }

    fn parse(text: &str) -> Self {
        Self {
            saved: text.lines().filter_map(parse).collect(),
        }
    }

    fn wanted(&self, set: &str, identity: &str) -> Option<&Saved> {
        self.saved
            .iter()
            .find(|saved| saved.set == set && saved.identity == identity)
    }

    pub fn is_off(&self, set: &str, identity: &str) -> bool {
        self.wanted(set, identity)
            .is_some_and(|saved| !saved.enabled)
    }

    pub fn choose(&self, set: &str, identity: &str, modes: &[Mode]) -> Option<Mode> {
        let preferred = modes
            .iter()
            .find(|mode| mode.mode_type().contains(ModeTypeFlags::PREFERRED))
            .or_else(|| modes.first())
            .copied();
        let Some(wanted) = self.wanted(set, identity) else {
            return preferred;
        };
        modes
            .iter()
            .filter(|mode| mode.size() == wanted.size)
            .min_by(|a, b| {
                (refresh_rate(a) - wanted.rate)
                    .abs()
                    .total_cmp(&(refresh_rate(b) - wanted.rate).abs())
            })
            .copied()
            .or(preferred)
    }
}

const HDMI_SCRAMBLING_ABOVE_KHZ: u32 = 340_000;
const WAKE_RATE: f64 = 60.0;

/// Some monitors stay black when the first picture after standby already needs
/// HDMI scrambling, so the splash wakes them in the mode of the same size closest
/// to 60 Hz, which every HDMI input takes, before switching to `mode`.
pub fn hdmi_wake_mode(mode: &Mode, modes: &[Mode]) -> Option<Mode> {
    if mode.clock() <= HDMI_SCRAMBLING_ABOVE_KHZ {
        return None;
    }
    modes
        .iter()
        .filter(|candidate| {
            candidate.size() == mode.size()
                && candidate.clock() <= HDMI_SCRAMBLING_ABOVE_KHZ
                && !candidate.flags().contains(ModeFlags::INTERLACE)
        })
        .min_by(|a, b| {
            (refresh_rate(a) - WAKE_RATE)
                .abs()
                .total_cmp(&(refresh_rate(b) - WAKE_RATE).abs())
        })
        .copied()
}

pub fn refresh_rate(mode: &Mode) -> f64 {
    let (_, _, htotal) = mode.hsync();
    let (_, _, vtotal) = mode.vsync();
    let mut rate = mode.clock() as f64 * 1000.0 / (htotal as f64 * vtotal as f64);
    if mode.flags().contains(ModeFlags::INTERLACE) {
        rate *= 2.0;
    }
    if mode.flags().contains(ModeFlags::DBLSCAN) {
        rate /= 2.0;
    }
    if mode.vscan() > 1 {
        rate /= mode.vscan() as f64;
    }
    rate
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAVED: &str = "\
HKC 34GH949BW3 1\tHKC 34GH949BW3 1\t0\t0\t120\t3440\t1440\t165001\t0\t1\t1
HKC 34GH949BW3 1 + XYZ TV HDMI-A-1\tHKC 34GH949BW3 1\t0\t0\t120\t2560\t1080\t60000\t0\t1\t0
HKC 34GH949BW3 1 + XYZ TV HDMI-A-1\tXYZ TV HDMI-A-1\t2560\t0\t120\t1920\t1080\t60000\t0\t0\t0
";

    #[test]
    fn picks_the_arrangement_saved_for_the_connected_monitors() {
        let hints = ModeHints::parse(SAVED);
        let (screen, tv) = ("HKC 34GH949BW3 1", "XYZ TV HDMI-A-1");
        let alone = hints.wanted(screen, screen).unwrap();
        assert_eq!((alone.size, alone.rate), ((3440, 1440), 165.001));
        let both = monitor_set(&[tv.into(), screen.into()]);
        assert_eq!(hints.wanted(&both, screen).unwrap().size, (2560, 1080));
        assert!(hints.is_off(&both, tv));
        assert!(!hints.is_off(tv, tv));
        assert!(hints.wanted(tv, tv).is_none());
    }

    fn mode(clock: u32, htotal: u16, vtotal: u16) -> Mode {
        Mode::from(drm_ffi::drm_mode_modeinfo {
            clock,
            hdisplay: 1920,
            htotal,
            vdisplay: 1080,
            vtotal,
            ..Default::default()
        })
    }

    #[test]
    fn hdmi_modes_needing_scrambling_wake_at_sixty_hertz() {
        let fast = mode(380_930, 2080, 1110);
        let modes = [fast, mode(297_000, 2200, 1125), mode(148_500, 2200, 1125)];
        let waking = hdmi_wake_mode(&fast, &modes).unwrap();
        assert_eq!(waking.clock(), 148_500);
        assert_eq!(hdmi_wake_mode(&waking, &modes), None);
    }
}
