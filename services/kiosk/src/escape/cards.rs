use std::collections::HashMap;
use std::ffi::{CStr, CString, c_char, c_long, c_ulong, c_void};
use std::ptr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::thread;

use libloading::Library;
use tokio::sync::mpsc::UnboundedSender;

type Context = c_long;

const SCOPE_SYSTEM: c_ulong = 2;
const STATE_CHANGED: c_ulong = 0x0002;
const STATE_PRESENT: c_ulong = 0x0020;
const INFINITE: c_ulong = 0xFFFF_FFFF;
const FIRST_READER: c_ulong = 10_000;
const TIMED_OUT: c_long = 0x8010_000A;
const READERS_CHANGING: &CStr = c"\\\\?PnP?\\Notification";

#[repr(C)]
struct ReaderState {
    reader: *const c_char,
    user_data: *mut c_void,
    current_state: c_ulong,
    event_state: c_ulong,
    atr_length: c_ulong,
    atr: [u8; 33],
}

impl ReaderState {
    fn new(reader: &CStr, current_state: c_ulong) -> Self {
        Self {
            reader: reader.as_ptr(),
            user_data: ptr::null_mut(),
            current_state,
            event_state: 0,
            atr_length: 0,
            atr: [0; 33],
        }
    }

    fn now(&self) -> c_ulong {
        self.event_state & !STATE_CHANGED
    }
}

#[allow(non_snake_case)]
struct PcscLite {
    _library: Library,
    SCardEstablishContext:
        unsafe extern "C" fn(c_ulong, *const c_void, *const c_void, *mut Context) -> c_long,
    SCardReleaseContext: unsafe extern "C" fn(Context) -> c_long,
    SCardListReaders:
        unsafe extern "C" fn(Context, *const c_char, *mut c_char, *mut c_ulong) -> c_long,
    SCardGetStatusChange:
        unsafe extern "C" fn(Context, c_ulong, *mut ReaderState, c_ulong) -> c_long,
}

impl PcscLite {
    fn load() -> Result<Self, libloading::Error> {
        let library = unsafe { Library::new("libpcsclite.so.1")? };
        unsafe {
            Ok(Self {
                SCardEstablishContext: *library.get(b"SCardEstablishContext\0")?,
                SCardReleaseContext: *library.get(b"SCardReleaseContext\0")?,
                SCardListReaders: *library.get(b"SCardListReaders\0")?,
                SCardGetStatusChange: *library.get(b"SCardGetStatusChange\0")?,
                _library: library,
            })
        }
    }
}

fn pcsc() -> Option<&'static PcscLite> {
    static PCSC: OnceLock<Option<PcscLite>> = OnceLock::new();
    PCSC.get_or_init(|| PcscLite::load().ok()).as_ref()
}

/// A connection to pcscd, which owns every card reader.
struct Readers {
    pcsc: &'static PcscLite,
    context: Context,
}

impl Readers {
    fn connect() -> Result<Self, String> {
        let pcsc = pcsc().ok_or("pcsc-lite isn't there")?;
        let mut context = 0;
        let status = unsafe {
            (pcsc.SCardEstablishContext)(SCOPE_SYSTEM, ptr::null(), ptr::null(), &raw mut context)
        };
        if status != 0 {
            return Err(format!("pcscd didn't answer: {status:#x}"));
        }
        Ok(Self { pcsc, context })
    }

    fn names(&self) -> Vec<CString> {
        let mut length = 0;
        let list = |buffer: *mut c_char, length: &mut c_ulong| unsafe {
            (self.pcsc.SCardListReaders)(self.context, ptr::null(), buffer, length)
        };
        if list(ptr::null_mut(), &mut length) != 0 {
            return Vec::new();
        }
        let mut buffer = vec![0 as c_char; usize::try_from(length).unwrap_or(0)];
        if list(buffer.as_mut_ptr(), &mut length) != 0 {
            return Vec::new();
        }
        let bytes: Vec<u8> = buffer.iter().map(|byte| *byte as u8).collect();
        bytes
            .split(|byte| *byte == 0)
            .filter(|name| !name.is_empty())
            .filter_map(|name| CString::new(name).ok())
            .collect()
    }

    fn wait(&self, states: &mut [ReaderState], timeout: c_ulong) -> c_long {
        unsafe {
            (self.pcsc.SCardGetStatusChange)(
                self.context,
                timeout,
                states.as_mut_ptr(),
                states.len() as c_ulong,
            )
        }
    }

    /// Calls `arrived` for every card put into or tapped onto a reader, until no reader is
    /// left. With `quiet`, cards in the readers there at the start were there before.
    fn follow(&self, mut quiet: bool, arrived: impl Fn()) -> Result<(), String> {
        let mut known: HashMap<CString, c_ulong> = HashMap::new();
        let mut readers_changed = 0;
        let mut had_readers = false;
        loop {
            let names = self.names();
            if names.is_empty() && had_readers {
                return Ok(());
            }
            had_readers |= !names.is_empty();
            known.retain(|name, _| names.contains(name));
            let mut states: Vec<ReaderState> =
                std::iter::once(ReaderState::new(READERS_CHANGING, readers_changed))
                    .chain(
                        names.iter().map(|name| {
                            ReaderState::new(name, known.get(name).copied().unwrap_or(0))
                        }),
                    )
                    .collect();
            let timeout = if names.is_empty() {
                FIRST_READER
            } else {
                INFINITE
            };
            match self.wait(&mut states, timeout) {
                0 => {}
                TIMED_OUT => return Ok(()),
                status => return Err(format!("pcscd stopped answering: {status:#x}")),
            }
            readers_changed = states[0].now();
            for (name, state) in names.iter().zip(&states[1..]) {
                let before = state.current_state;
                let present = state.now() & STATE_PRESENT != 0;
                let came = if before == 0 {
                    !quiet
                } else {
                    before & STATE_PRESENT == 0
                };
                if present && came {
                    arrived();
                }
                known.insert(name.clone(), state.now());
            }
            quiet = false;
        }
    }
}

impl Drop for Readers {
    fn drop(&mut self) {
        unsafe { (self.pcsc.SCardReleaseContext)(self.context) };
    }
}

/// Watches the card readers on a thread of its own while any is plugged in, and lets go of
/// pcscd once the last one is gone.
pub struct Cards {
    watching: Arc<AtomicBool>,
    arrived: UnboundedSender<()>,
}

impl Cards {
    pub fn new(arrived: UnboundedSender<()>) -> Self {
        Self {
            watching: Arc::default(),
            arrived,
        }
    }

    /// Starts watching unless it is already. With `quiet`, cards already in a reader don't
    /// count as arriving.
    pub fn watch(&self, quiet: bool) {
        if self.watching.swap(true, Ordering::SeqCst) {
            return;
        }
        let watching = self.watching.clone();
        let arrived = self.arrived.clone();
        thread::spawn(move || {
            let followed = Readers::connect().and_then(|readers| {
                readers.follow(quiet, || {
                    let _ = arrived.send(());
                })
            });
            if let Err(error) = followed {
                eprintln!("Stopped watching the card readers: {error}");
            }
            watching.store(false, Ordering::SeqCst);
        });
    }
}
