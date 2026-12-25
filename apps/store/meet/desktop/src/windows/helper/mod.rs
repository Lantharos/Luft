mod drive;
mod luft;
mod setup;
mod stick;
mod system;

use std::fs::{File, OpenOptions};
use std::os::windows::io::AsRawHandle;

use serde_json::Value;
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::Pipes::GetNamedPipeServerProcessId;
use windows::Win32::System::Threading::{
    CreateMutexW, INFINITE, ReleaseMutex, WaitForSingleObject,
};
use windows::core::{Owned, w};

use crate::protocol::{Call, Fitting, Preparing, Resizing, Restarting, Searching, Sourced};
pub use crate::serving::Context;
use setup::{pack, prepare, refresh, undo};

pub const ARGUMENT: &str = "--meet-helper";

pub struct Link {
    pipe: String,
    parent: u32,
    pub locale: String,
}

pub fn requested() -> Option<Link> {
    let mut args = std::env::args().skip(1);
    (args.next()? == ARGUMENT).then_some(())?;
    Some(Link {
        pipe: args.next()?,
        parent: args.next()?.parse().ok()?,
        locale: args.next()?,
    })
}

fn server_is(pipe: &File, parent: u32) -> bool {
    let mut server = 0u32;
    unsafe { GetNamedPipeServerProcessId(HANDLE(pipe.as_raw_handle()), &mut server) }.is_ok()
        && server == parent
}

struct Alone(Owned<HANDLE>);

impl Alone {
    /// Waits for the helper of a Meet Luft that has closed to clear up after itself.
    fn wait() -> windows::core::Result<Self> {
        let name = w!(r"Global\com.lantharos.meet.helper");
        let mutex = unsafe { Owned::new(CreateMutexW(None, false, name)?) };
        unsafe { WaitForSingleObject(*mutex, INFINITE) };
        Ok(Self(mutex))
    }
}

impl Drop for Alone {
    fn drop(&mut self) {
        let _ = unsafe { ReleaseMutex(*self.0) };
    }
}

fn handle(context: &Context, call: Call) -> Result<Value, String> {
    let _alone = Alone::wait().map_err(|error| error.to_string())?;
    let value = match call {
        Call::Check(Sourced { source }) => serde_json::to_value(prepare::check(&source)?),
        Call::Prepare(Preparing {
            luft,
            source,
            place,
        }) => serde_json::to_value(prepare::prepare(context, luft, &source, &place)?),
        Call::Refresh(Sourced { source }) => {
            serde_json::to_value(refresh::refresh(context, &source)?)
        }
        Call::Pack(packing) => serde_json::to_value(pack::pack(context, &packing)?),
        Call::Restart(Restarting {
            intent,
            windows,
            hints,
        }) => serde_json::to_value(drive::state::restart(intent, windows, hints)?),
        Call::Tidy => serde_json::to_value(prepare::tidy()?),
        Call::FirmwareSettings => serde_json::to_value(system::firmware::restart_into_settings()?),
        Call::Undo => serde_json::to_value(undo::undo(context)?),
        Call::Luft => serde_json::to_value(luft::details()?),
        Call::LuftRange => serde_json::to_value(luft::range()?),
        Call::ResizeLuft(Resizing { size }) => serde_json::to_value(luft::resize(context, size)?),
        Call::CancelResize => serde_json::to_value(luft::cancel()?),
        Call::GiveWindows => serde_json::to_value(luft::give_windows()?),
        Call::StartLuft => serde_json::to_value(luft::start()?),
        Call::RemoveLuft => serde_json::to_value(luft::remove(context)?),
        Call::Sticks(Searching { iso }) => serde_json::to_value(stick::sticks(iso.as_deref())?),
        Call::Flash { stick, image } => {
            serde_json::to_value(stick::flash(context, &stick, &image)?)
        }
        Call::VentoyRoom(Fitting { stick, needed }) => {
            serde_json::to_value(stick::room(&stick, needed)?)
        }
        Call::AddToVentoy {
            stick,
            image,
            replace,
        } => serde_json::to_value(stick::add_to_ventoy(context, &stick, &image, replace)?),
    };
    value.map_err(|error| error.to_string())
}

pub fn serve(link: Link) {
    let calls = OpenOptions::new()
        .read(true)
        .open(format!("{}-calls", link.pipe));
    let replies = OpenOptions::new()
        .write(true)
        .open(format!("{}-replies", link.pipe));
    let (Ok(calls), Ok(replies)) = (calls, replies) else {
        return;
    };
    if !server_is(&calls, link.parent) || !server_is(&replies, link.parent) {
        return;
    }
    let context = Context::new(replies);
    crate::serving::serve(calls, &context, handle);
}
