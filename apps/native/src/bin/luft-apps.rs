use luft_native::apps::{rover, schelf, settings, terminal};

/// The apps ship as one program under each app's name.
fn main() -> Result<(), adler::Error> {
    let program = std::env::current_exe()?;
    match program.file_name().and_then(std::ffi::OsStr::to_str) {
        Some("settings") => settings::main(),
        Some("rover") => rover::main(),
        Some("schelf") => schelf::main(),
        Some("terminal") => terminal::main(),
        _ => {
            eprintln!("{} isn't named after an app", program.display());
            std::process::exit(2)
        }
    }
}
