use futures_util::future::join;
use sabine::{
    AppEvent, BackdropPreference, BackdropRole, SabineColor, SabineLifecyclePolicy,
    SabineProcessHandle, SabineWindow, SingleInstancePolicy, WindowInsets, WindowRegion,
    WindowRegions,
};
use serde::Serialize;
use specta::Type;

use crate::bridge::events::Events;
use crate::desktop::palette::{self, Palette};
use crate::desktop::{
    self, Values, corners::Corners, lines::Lines, motion::Motion, posture::Posture,
    typography::Typography,
};
use crate::probe::Probe;

// Kestrel rounds windows to 15px, so the blur and input regions follow it
const WINDOW_RADIUS: i32 = 15;
const SHEET_INSET: i32 = 8;
const SHEET_RADIUS: i32 = 9;
const LIGHT_SHEET: SabineColor = SabineColor::rgb8(251, 251, 249);
const DARK_SHEET: SabineColor = SabineColor::rgb8(30, 30, 28);

const CLOSE_ASKED: AppEvent<()> = AppEvent::new("window.closeAsked");

#[derive(Clone, Copy)]
pub struct Backdrop {
    pub role: BackdropRole,
    pub preference: BackdropPreference,
}

impl Backdrop {
    pub const WINDOW: Self = Self {
        role: BackdropRole::Window,
        preference: BackdropPreference::User,
    };
}

pub struct GlassWindow<'a> {
    pub title: &'a str,
    pub size: (u32, u32),
    pub min_size: (u32, u32),
    pub sidebar_width: i32,
    pub single_instance: Option<&'a str>,
    pub backdrop: Backdrop,
}

impl GlassWindow<'_> {
    pub fn apply(&self, window: SabineWindow) -> SabineWindow {
        let window = self.glass_regions(
            window
                .title(self.title)
                .size(self.size.0, self.size.1)
                .min_size(self.min_size.0, self.min_size.1)
                .frameless()
                .glass()
                .background_colors(LIGHT_SHEET, DARK_SHEET)
                .backdrop(self.backdrop.role, self.backdrop.preference)
                .lifecycle_policy(SabineLifecyclePolicy::browser_tab())
                .input_region(WindowRegion::rounded_rect(WINDOW_RADIUS)),
        );

        match self.single_instance {
            Some(id) => window
                .single_instance_id(id)
                .single_instance(SingleInstancePolicy::FocusExisting),
            None => window,
        }
    }

    fn glass_regions(&self, window: SabineWindow) -> SabineWindow {
        if self.sidebar_width == 0 {
            return window.regions(whole_window_regions(false));
        }
        let sheet = WindowInsets::new(self.sidebar_width, SHEET_INSET, SHEET_INSET, SHEET_INSET);
        window
            .blur_region(WindowRegion::around_inset(
                WINDOW_RADIUS,
                sheet,
                SHEET_RADIUS,
            ))
            .opaque_region(WindowRegion::inset(sheet, SHEET_RADIUS))
    }
}

/// Regions of a window without a sidebar: glass all over while it is
/// `see_through`, otherwise one opaque sheet.
pub fn whole_window_regions(see_through: bool) -> WindowRegions {
    let window = WindowRegion::rounded_rect(WINDOW_RADIUS);
    let regions = WindowRegions::new().input(window.clone());
    if see_through {
        regions.blur(window).opaque(WindowRegion::empty())
    } else {
        regions.blur(WindowRegion::empty()).opaque(window)
    }
}

/// Leaves closing the window to its page. Someone closing it from outside the
/// page, such as with Alt+F4 or from the taskbar, reaches the page as
/// `events.windowCloseAsked`, and the page closes the window itself once
/// nothing would be lost.
pub fn page_closes(window: SabineWindow, events: &Events) -> SabineWindow {
    let events = events.clone();
    window
        .bridge_event(&CLOSE_ASKED)
        .on_close_requested(move |_| !events.emit(CLOSE_ASKED, ()))
}

#[derive(Serialize, Type)]
pub struct Locale {
    languages: Vec<String>,
    formats: String,
    fixed: bool,
}

#[derive(Serialize, Type)]
pub struct Appearance {
    palette: Option<Palette>,
    typography: Typography,
    motion: Motion,
    corners: Corners,
    lines: Lines,
    posture: Posture,
    keyboard: bool,
    locale: Locale,
}

impl Appearance {
    pub async fn current() -> Self {
        let (palette, values) = join(palette::palette(), Values::current()).await;
        Self {
            palette,
            typography: Typography::from(&values),
            motion: Motion::from(&values),
            corners: Corners::from(&values),
            lines: Lines::from(&values),
            posture: Posture::from(&values),
            keyboard: desktop::keyboard::attached(&values),
            locale: Locale {
                languages: luft_i18n::requested(),
                formats: luft_i18n::formats(),
                fixed: luft_i18n::overridden(),
            },
        }
    }
}

pub fn run(
    events: &Events,
    build: impl FnOnce(SabineWindow) -> SabineWindow,
    started: impl FnOnce(Events),
) -> ! {
    run_with_process(events, build, |events, _| started(events))
}

/// Like [`run`], for apps that also reach their process, such as to claim
/// the native surfaces their pages place.
pub fn run_with_process(
    events: &Events,
    build: impl FnOnce(SabineWindow) -> SabineWindow,
    started: impl FnOnce(Events, SabineProcessHandle),
) -> ! {
    luft_dbus::panics::report();
    let events = events.clone();
    let probe = Probe::from_environment();
    let declared = probe.clone();
    SabineWindow::main_with_process(
        move |window| {
            let window = desktop::declare_appearance(build(window));
            Ok(match &declared {
                Some(probe) => probe.declare(window),
                None => window,
            })
        },
        move |process| {
            events.attach(process.bridge_event_emitter());
            if let Some(probe) = probe {
                probe.serve(process.bridge_event_emitter());
            }
            crate::spawn(palette::watch_palette(events.clone()));
            crate::spawn(desktop::watch(events.clone()));
            started(events, process.handle());
        },
    )
}
