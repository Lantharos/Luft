mod disks;
mod efi;
mod esp;
mod live;
mod machine;
mod place;
mod prepare;
mod restart;
mod stick;
mod undo;

use std::fs::File;
use std::io;

use serde_json::Value;

use crate::protocol::{Call, Fitting, Preparing, Restarting, Searching, Sourced};
use crate::serving::{self, Context};

pub const ARGUMENT: &str = "--meet-helper";

pub fn requested() -> Option<String> {
    let mut args = std::env::args().skip(1);
    (args.next()? == ARGUMENT).then_some(())?;
    args.next()
}

const LOCK: &str = "/run/luft-meet.lock";

/// Waits for the helper of a Meet Luft that has closed to clear up after itself.
fn alone() -> io::Result<File> {
    let lock = File::create(LOCK)?;
    lock.lock()?;
    Ok(lock)
}

fn handle(context: &Context, call: Call) -> Result<Value, String> {
    let _alone = alone().map_err(|error| error.to_string())?;
    let value = match call {
        Call::Check(Sourced { source }) => serde_json::to_value(prepare::check(&source)?),
        Call::Prepare(Preparing { source, .. }) => {
            serde_json::to_value(prepare::prepare(context, &source)?)
        }
        Call::Refresh(Sourced { source }) => {
            serde_json::to_value(prepare::refresh(context, &source)?)
        }
        Call::Restart(Restarting { intent, hints, .. }) => {
            serde_json::to_value(restart::restart(intent, hints)?)
        }
        Call::FirmwareSettings => serde_json::to_value(restart::firmware_settings()?),
        Call::Undo => serde_json::to_value(undo::undo(context)?),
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
        Call::Luft => serde_json::to_value(None::<()>),
        Call::Pack(_)
        | Call::Tidy
        | Call::LuftRange
        | Call::ResizeLuft(_)
        | Call::CancelResize
        | Call::GiveWindows
        | Call::StartLuft
        | Call::RemoveLuft => {
            return Err("Meet Luft doesn't do that on Linux.".to_owned());
        }
    };
    value.map_err(|error| error.to_string())
}

const READABLE_BY_EVERYONE: libc::mode_t = 0o022;

pub fn serve() {
    unsafe { libc::umask(READABLE_BY_EVERYONE) };
    let context = Context::new(io::stdout());
    serving::serve(io::stdin(), &context, handle);
}
