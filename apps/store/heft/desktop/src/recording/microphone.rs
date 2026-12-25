use std::cell::Cell;
use std::rc::Rc;
use std::sync::mpsc::{self, Sender};
use std::thread::JoinHandle;
use std::time::Duration;

use pipewire as pw;
use pw::properties::properties;
use pw::spa;
use pw::stream::StreamState;
use spa::param::audio::{AudioFormat, AudioInfoRaw};
use spa::pod::Pod;

pub const RATE: u32 = 48_000;
/// How long the microphone may be silent before it's connected to afresh.
const PATIENCE: Duration = Duration::from_secs(3);
const ATTEMPTS: u32 = 10;

pub struct Microphone {
    quit: pw::channel::Sender<()>,
    thread: Option<JoinHandle<()>>,
}

impl Microphone {
    /// Records into `samples`, reconnecting when the microphone or the sound
    /// server goes away, and calls `lost` if it doesn't come back.
    pub fn open(
        samples: Sender<Vec<f32>>,
        lost: impl FnOnce(String) + Send + 'static,
    ) -> Result<Self, String> {
        let (quit, quit_receiver) = pw::channel::channel();
        let (opened, opened_receiver) = mpsc::channel();
        let thread = std::thread::Builder::new()
            .name("microphone".into())
            .spawn(move || match record(&samples, quit_receiver, &opened) {
                Ok(Ended::Stopped) => {}
                Ok(Ended::Lost) => lost("The microphone stopped".to_string()),
                Err(error) => {
                    let _ = opened.send(Err(error));
                }
            })
            .map_err(|error| error.to_string())?;
        opened_receiver
            .recv()
            .map_err(|_| "The microphone stopped".to_string())??;
        Ok(Self {
            quit,
            thread: Some(thread),
        })
    }

    /// Whether it still records or tries to reconnect.
    pub fn listens(&self) -> bool {
        self.thread
            .as_ref()
            .is_some_and(|thread| !thread.is_finished())
    }
}

impl Drop for Microphone {
    fn drop(&mut self) {
        let _ = self.quit.send(());
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

fn format() -> Result<Vec<u8>, String> {
    let mut info = AudioInfoRaw::new();
    info.set_format(AudioFormat::F32LE);
    info.set_rate(RATE);
    info.set_channels(1);
    let object = spa::pod::Object {
        type_: spa::utils::SpaTypes::ObjectParamFormat.as_raw(),
        id: spa::param::ParamType::EnumFormat.as_raw(),
        properties: info.into(),
    };
    spa::pod::serialize::PodSerializer::serialize(
        std::io::Cursor::new(Vec::new()),
        &spa::pod::Value::Object(object),
    )
    .map(|(cursor, _)| cursor.into_inner())
    .map_err(|error| format!("{error:?}"))
}

enum Ended {
    Stopped,
    Lost,
}

#[derive(Clone, Copy, PartialEq)]
enum Flow {
    Starting,
    Streaming,
    Stalled,
    Broken,
}

/// A stream from the microphone, listened to for as long as this lives.
struct Capture {
    _stream_listener: pw::stream::StreamListener<Sender<Vec<f32>>>,
    _stream: pw::stream::StreamRc,
    _core_listener: pw::core::Listener,
    _core: pw::core::CoreRc,
}

fn connect(
    context: &pw::context::ContextRc,
    mainloop: &pw::main_loop::MainLoopRc,
    flow: &Rc<Cell<Flow>>,
    samples: Sender<Vec<f32>>,
) -> Result<Capture, String> {
    let failed = |error: pw::Error| error.to_string();
    let core = context.connect_rc(None).map_err(failed)?;
    let (broken, waking) = (flow.clone(), mainloop.clone());
    let core_listener = core
        .add_listener_local()
        .error(move |id, _, _, _| {
            if id == pw::core::PW_ID_CORE {
                broken.set(Flow::Broken);
                waking.quit();
            }
        })
        .register();
    let props = properties! {
        *pw::keys::MEDIA_TYPE => "Audio",
        *pw::keys::MEDIA_CATEGORY => "Capture",
        *pw::keys::MEDIA_ROLE => "Production",
        *pw::keys::APP_NAME => "Heft",
        *pw::keys::APP_ID => crate::APP_ID,
        *pw::keys::APP_ICON_NAME => crate::APP_ID,
        *pw::keys::NODE_NAME => "heft-recording",
        *pw::keys::NODE_DESCRIPTION => "Heft recording a class",
    };
    let stream =
        pw::stream::StreamRc::new(core.clone(), "Heft recording", props).map_err(failed)?;
    let (changed, waking) = (flow.clone(), mainloop.clone());
    let stream_listener = stream
        .add_local_listener_with_user_data(samples)
        .state_changed(move |_, _, _, state| {
            changed.set(match state {
                StreamState::Streaming => Flow::Streaming,
                StreamState::Connecting | StreamState::Paused => Flow::Stalled,
                StreamState::Error(_) | StreamState::Unconnected => Flow::Broken,
            });
            waking.quit();
        })
        .process(|stream, samples| {
            let Some(mut buffer) = stream.dequeue_buffer() else {
                return;
            };
            let Some(data) = buffer.datas_mut().first_mut() else {
                return;
            };
            let size = data.chunk().size() as usize;
            let Some(bytes) = data.data() else {
                return;
            };
            let audio: Vec<f32> = bytes[..size.min(bytes.len())]
                .as_chunks::<4>()
                .0
                .iter()
                .map(|sample| f32::from_le_bytes(*sample))
                .collect();
            let _ = samples.send(audio);
        })
        .register()
        .map_err(failed)?;
    let format = format()?;
    let mut params = [Pod::from_bytes(&format).ok_or("Couldn't describe the audio format")?];
    stream
        .connect(
            spa::utils::Direction::Input,
            None,
            pw::stream::StreamFlags::AUTOCONNECT | pw::stream::StreamFlags::MAP_BUFFERS,
            &mut params,
        )
        .map_err(failed)?;
    Ok(Capture {
        _stream_listener: stream_listener,
        _stream: stream,
        _core_listener: core_listener,
        _core: core,
    })
}

fn record(
    samples: &Sender<Vec<f32>>,
    quit: pw::channel::Receiver<()>,
    opened: &Sender<Result<(), String>>,
) -> Result<Ended, String> {
    let failed = |error: pw::Error| error.to_string();
    pw::init();
    let mainloop = pw::main_loop::MainLoopRc::new(None).map_err(failed)?;
    let context = pw::context::ContextRc::new(&mainloop, None).map_err(failed)?;
    let stopped = Rc::new(Cell::new(false));
    let (stop, waking) = (stopped.clone(), mainloop.clone());
    let _quit = quit.attach(mainloop.loop_(), move |()| {
        stop.set(true);
        waking.quit();
    });
    let expired = Rc::new(Cell::new(false));
    let (expire, waking) = (expired.clone(), mainloop.clone());
    let timer = mainloop.loop_().add_timer(move |_| {
        expire.set(true);
        waking.quit();
    });
    let wait = |length: Option<Duration>| {
        expired.set(false);
        let _ = timer.update_timer(length, None);
    };

    let flow = Rc::new(Cell::new(Flow::Starting));
    let mut capture = Some(connect(&context, &mainloop, &flow, samples.clone())?);
    let _ = opened.send(Ok(()));
    let mut failures = 0;
    loop {
        if capture.is_some() {
            wait(Some(PATIENCE));
            let mut waiting = true;
            while !stopped.get() && !expired.get() && flow.get() != Flow::Broken {
                mainloop.run();
                let streaming = flow.get() == Flow::Streaming;
                if streaming {
                    failures = 0;
                }
                if streaming == waiting {
                    waiting = !streaming;
                    wait(waiting.then_some(PATIENCE));
                }
            }
        }
        if stopped.get() {
            return Ok(Ended::Stopped);
        }
        drop(capture.take());
        failures += 1;
        if failures == ATTEMPTS {
            return Ok(Ended::Lost);
        }
        wait(Some(Duration::from_secs(1)));
        while !stopped.get() && !expired.get() {
            mainloop.run();
        }
        if stopped.get() {
            return Ok(Ended::Stopped);
        }
        flow.set(Flow::Starting);
        capture = connect(&context, &mainloop, &flow, samples.clone()).ok();
    }
}
