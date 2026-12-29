use std::io::Cursor;
use std::thread::JoinHandle;

use luft_i18n::t;
use pipewire as pw;
use pw::properties::properties;
use pw::spa;
use sabine::AppEvent;
use serde::Serialize;
use spa::param::audio::{AudioFormat, AudioInfoRaw};
use spa::pod::Pod;
use spa::pod::serialize::PodSerializer;
use specta::Type;

use super::Direction;
use crate::L10N;

pub const SOUND_LEVEL: AppEvent<Level> = AppEvent::new("sound.level");
const UPDATES_PER_SECOND: u32 = 25;

#[derive(Serialize, Type, Clone, Copy)]
pub struct Level {
    pub(super) direction: Direction,
    pub(super) peak: f32,
}

#[derive(Default)]
pub struct Meters([Option<Meter>; 2]);

impl Meters {
    pub fn follow(
        &mut self,
        devices: Option<(&str, &str)>,
        emit: impl Fn(Direction, f32) + Send + Clone + 'static,
    ) {
        let (output, input) = devices.unwrap_or_default();
        let targets = [(Direction::Output, output), (Direction::Input, input)];
        for ((direction, device), meter) in targets.into_iter().zip(&mut self.0) {
            if device.is_empty() {
                *meter = None;
            } else if meter.as_ref().is_none_or(|meter| meter.device != device) {
                *meter = None;
                *meter = Meter::start(direction, device.into(), emit.clone());
            }
        }
    }
}

struct Meter {
    device: String,
    quit: pw::channel::Sender<()>,
    thread: Option<JoinHandle<()>>,
}

impl Meter {
    fn start(
        direction: Direction,
        device: String,
        emit: impl Fn(Direction, f32) + Send + 'static,
    ) -> Option<Self> {
        let (quit, quit_receiver) = pw::channel::channel();
        let target = device.clone();
        let thread = std::thread::Builder::new()
            .name("sound-meter".into())
            .spawn(move || {
                measure(direction, &target, emit, quit_receiver);
            })
            .ok()?;
        Some(Self {
            device,
            quit,
            thread: Some(thread),
        })
    }
}

impl Drop for Meter {
    fn drop(&mut self) {
        let _ = self.quit.send(());
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

fn format() -> Option<Vec<u8>> {
    let mut info = AudioInfoRaw::new();
    info.set_format(AudioFormat::F32LE);
    info.set_rate(UPDATES_PER_SECOND);
    info.set_channels(1);
    let object = spa::pod::Object {
        type_: spa::utils::SpaTypes::ObjectParamFormat.as_raw(),
        id: spa::param::ParamType::EnumFormat.as_raw(),
        properties: info.into(),
    };
    PodSerializer::serialize(Cursor::new(Vec::new()), &spa::pod::Value::Object(object))
        .ok()
        .map(|(bytes, _)| bytes.into_inner())
}

fn peak(stream: &pw::stream::Stream) -> Option<f32> {
    let mut buffer = stream.dequeue_buffer()?;
    let data = buffer.datas_mut().first_mut()?;
    let size = data.chunk().size() as usize;
    let bytes = data.data()?;
    let samples = bytes[..size.min(bytes.len())].as_chunks::<4>().0;
    samples.last().map(|sample| f32::from_le_bytes(*sample))
}

fn measure(
    direction: Direction,
    device: &str,
    emit: impl Fn(Direction, f32) + 'static,
    quit: pw::channel::Receiver<()>,
) -> Option<()> {
    pw::init();
    let mainloop = pw::main_loop::MainLoopRc::new(None).ok()?;
    let context = pw::context::ContextRc::new(&mainloop, None).ok()?;
    let core = context.connect_rc(None).ok()?;
    let name = t!(L10N, "desktop-sound-meter-stream");
    let capture_sink = match direction {
        Direction::Output => "true",
        Direction::Input => "false",
    };
    let props = properties! {
        *pw::keys::MEDIA_TYPE => "Audio",
        *pw::keys::MEDIA_CATEGORY => "Capture",
        *pw::keys::APP_NAME => t!(L10N, "desktop-app-name"),
        *pw::keys::APP_ID => "com.lantharos.settings",
        *pw::keys::APP_ICON_NAME => "preferences-system",
        "target.object" => device,
        *pw::keys::STREAM_CAPTURE_SINK => capture_sink,
        *pw::keys::NODE_DONT_RECONNECT => "true",
        *pw::keys::NODE_LATENCY => format!("1/{UPDATES_PER_SECOND}"),
        "resample.peaks" => "true",
    };
    let stream = pw::stream::StreamBox::new(&core, &name, props).ok()?;
    let _listener = stream
        .add_local_listener_with_user_data(emit)
        .process(move |stream, emit| {
            if let Some(level) = peak(stream) {
                let peak = level.abs().clamp(0.0, 1.0);
                emit(direction, peak);
            }
        })
        .register()
        .ok()?;
    let format = format()?;
    let mut params = [Pod::from_bytes(&format)?];
    stream
        .connect(
            spa::utils::Direction::Input,
            None,
            pw::stream::StreamFlags::AUTOCONNECT | pw::stream::StreamFlags::MAP_BUFFERS,
            &mut params,
        )
        .ok()?;
    let quitting = mainloop.clone();
    let _quit = quit.attach(mainloop.loop_(), move |()| quitting.quit());
    mainloop.run();
    Some(())
}
