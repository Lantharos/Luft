use luft_native::apps::{rover, schelf, settings};

/// The apps ship as one program under each app's name. App sandboxes also have Schelf under the
/// names of the tools it stands in for.
fn main() -> Result<(), adler::Error> {
    let program = std::env::current_exe()?;
    match program.file_name().and_then(std::ffi::OsStr::to_str) {
        Some("settings") => settings::main(),
        Some("rover") => rover::main(),
        _ => schelf::main(),
    }
}
