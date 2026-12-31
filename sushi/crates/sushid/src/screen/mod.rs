mod crossfade;
pub mod firmware;

use std::io;
use std::path::Path;
use std::time::{Duration, Instant};

use sushi::display::{Card, Display, ModeHints};
use sushi::scene::panels::menu;
use sushi::scene::{
    FADE_SECONDS, Menu, Notice, Prompt, Rect, Scene, Status, Visuals, ease, is_shaking,
};

use crossfade::Crossfade;
use firmware::Firmware;

const MONITOR_WAKE_TIME: Duration = Duration::from_secs(2);

#[derive(Clone, Copy, Debug)]
pub struct Fader {
    from: f32,
    to: f32,
    since: f32,
}

impl Fader {
    pub fn at(value: f32) -> Self {
        Self {
            from: value,
            to: value,
            since: f32::NEG_INFINITY,
        }
    }

    pub fn value(&self, now: f32) -> f32 {
        self.from + (self.to - self.from) * ease((now - self.since) / FADE_SECONDS)
    }

    pub fn fade_to(&mut self, to: f32, now: f32) {
        if to != self.to {
            *self = Self {
                from: self.value(now),
                to,
                since: now,
            };
        }
    }

    pub fn settled(&self, now: f32) -> bool {
        now - self.since >= FADE_SECONDS
    }
}

#[derive(Clone, Copy)]
pub struct Look {
    pub logo: Fader,
    pub loader: Fader,
    pub prompt: Fader,
    pub notice: Fader,
    pub menu: Fader,
}

impl Look {
    pub fn settled(&self, now: f32) -> bool {
        self.logo.settled(now)
            && self.loader.settled(now)
            && self.prompt.settled(now)
            && self.notice.settled(now)
            && self.menu.settled(now)
    }

    pub fn is_animating(&self, now: f32, prompt: Option<&Prompt>) -> bool {
        !self.settled(now)
            || self.loader.value(now) > 0.0
            || prompt.is_some_and(|prompt| is_shaking(prompt, now))
    }
}

#[derive(Clone, Default, PartialEq)]
struct Shown {
    logo: f32,
    loader: f32,
    caption: bool,
    prompt: f32,
    content: Option<Prompt>,
    status: Option<(Status, f32)>,
    notice: f32,
    notice_content: Option<Notice>,
    menu: f32,
    menu_content: Option<Menu>,
}

pub struct Content<'a> {
    pub caption: Option<&'a str>,
    pub prompt: Option<&'a Prompt>,
    pub status: Option<(Status, f32)>,
    pub notice: Option<&'a Notice>,
    pub menu: Option<&'a Menu>,
}

pub struct Screen {
    display: Display,
    scenes: Vec<Scene>,
    shown: Option<Shown>,
    crossfade: Option<Crossfade>,
    lit_at: Option<Instant>,
}

impl Screen {
    pub fn new(display: Display, firmware: &Firmware, previous: Option<Scene>) -> Self {
        let monitor = firmware.stretched_over(&display);
        let logo = firmware.logo_on(&display);
        let scenes: Vec<Scene> = display
            .sizes()
            .into_iter()
            .map(|size| Scene::new(size, monitor.unwrap_or(size), logo.clone()))
            .collect();
        let crossfade = previous.and_then(|previous| Crossfade::between(&previous, &scenes));
        Self {
            display,
            scenes,
            shown: None,
            crossfade,
            lit_at: None,
        }
    }

    pub fn refresh(self, hints: &ModeHints, firmware: &Firmware) -> io::Result<Self> {
        let (display, changed) = self.display.refresh(hints)?;
        Ok(if changed {
            Self::new(display, firmware, self.scenes.into_iter().next())
        } else {
            Self { display, ..self }
        })
    }

    pub fn is_crossfading(&self) -> bool {
        self.crossfade.is_some()
    }

    pub fn invalidate(&mut self) {
        self.shown = None;
    }

    pub fn path(&self) -> &Path {
        self.display.path()
    }

    pub fn display(&self) -> &Display {
        &self.display
    }

    pub fn details_lines(&self) -> usize {
        self.scenes
            .iter()
            .map(|scene| menu::visible_lines(&scene.layout))
            .min()
            .unwrap_or(1)
    }

    pub fn draw(
        &mut self,
        look: &Look,
        revealed: f32,
        now: f32,
        content: Content,
    ) -> io::Result<()> {
        let Content {
            caption,
            prompt,
            status,
            notice,
            menu,
        } = content;
        let next = Shown {
            logo: look.logo.value(now),
            loader: look.loader.value(now),
            caption: caption.is_some(),
            prompt: look.prompt.value(now) * revealed,
            content: prompt.cloned(),
            status: status.map(|(status, alpha)| (status, alpha * revealed)),
            notice: look.notice.value(now) * revealed,
            notice_content: notice.cloned(),
            menu: look.menu.value(now) * revealed,
            menu_content: menu.cloned(),
        };
        let visuals = Visuals {
            seconds: now,
            logo: next.logo,
            loader: next.loader,
            caption,
            prompt: prompt.map(|prompt| (prompt, next.prompt)),
            status: next.status.as_ref().map(|(status, alpha)| (status, *alpha)),
            notice: next
                .notice_content
                .as_ref()
                .map(|notice| (notice, next.notice)),
            menu: next.menu_content.as_ref().map(|menu| (menu, next.menu)),
        };
        let first = self.shown.is_none();
        let progress = self
            .crossfade
            .as_mut()
            .map(|crossfade| crossfade.progress(now));
        for (index, scene) in self.scenes.iter().enumerate() {
            let areas = match (&self.shown, &self.crossfade) {
                (None, _) => vec![scene.everything()],
                (Some(_), Some(crossfade)) => {
                    crossfade.area(index, scene, &visuals).into_iter().collect()
                }
                (Some(shown), None) => damage(scene, shown, &next, now),
            };
            for area in areas {
                let pixmap = match (&self.crossfade, progress) {
                    (Some(crossfade), Some(progress)) if progress < 1.0 => {
                        crossfade.render(index, scene, area, &visuals, progress)
                    }
                    _ => scene.render(area, &visuals),
                };
                if let Some(pixmap) = pixmap {
                    self.display.blit(index, area, &pixmap);
                }
            }
        }
        if progress.is_some_and(|progress| progress >= 1.0) {
            self.crossfade = None;
        }
        self.shown = Some(next);
        if first {
            self.display.show()?;
            self.lit_at.get_or_insert_with(Instant::now);
        }
        Ok(())
    }

    pub fn wake_remaining(&self) -> Option<Duration> {
        self.lit_at
            .filter(|_| self.display.is_waking())
            .map(|lit_at| MONITOR_WAKE_TIME.saturating_sub(lit_at.elapsed()))
    }

    pub fn finish_waking(&mut self, now: bool) {
        if !now && self.wake_remaining() != Some(Duration::ZERO) {
            return;
        }
        if let Err(error) = self.display.finish_waking() {
            eprintln!("Couldn't switch to the saved mode: {error}");
        }
    }

    pub fn release_master(&self) {
        self.display.release_master();
    }

    pub fn into_card(self) -> Card {
        self.display.into_card()
    }

    pub fn into_parts(self) -> (Option<Scene>, Card) {
        (self.scenes.into_iter().next(), self.display.into_card())
    }
}

fn damage(scene: &Scene, shown: &Shown, next: &Shown, now: f32) -> Vec<Rect> {
    let mut areas = Vec::new();
    if shown.logo != next.logo
        && let Some(logo) = scene.logo_area()
    {
        areas.push(logo);
    }
    if shown.loader > 0.0 || next.loader > 0.0 {
        areas.push(scene.loader_area());
    }
    if shown.caption != next.caption || (next.caption && shown.loader != next.loader) {
        areas.push(scene.caption_area());
    }
    let shaking = next
        .content
        .as_ref()
        .is_some_and(|prompt| is_shaking(prompt, now));
    if shown.prompt != next.prompt || shown.content != next.content || shaking {
        let marked = [&shown.content, &next.content]
            .into_iter()
            .flatten()
            .any(|prompt| prompt.marked);
        areas.push(scene.prompt_area(marked));
    }
    if shown.status != next.status {
        areas.push(scene.status_area());
    }
    if shown.notice != next.notice || shown.notice_content != next.notice_content {
        areas.push(scene.notice_area());
    }
    if shown.menu != next.menu || shown.menu_content != next.menu_content {
        areas.push(scene.menu_area());
    }
    areas
}
