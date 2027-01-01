use luft_native::apps::{
    barometer, disks, keyboards, rover, schelf, settings, terminal, terrarium,
};

/// The apps ship as one program under each app's name.
fn main() -> Result<(), adler::Error> {
    let program = std::env::current_exe()?;
    match program.file_name().and_then(std::ffi::OsStr::to_str) {
        Some("settings") => settings::main(),
        Some("rover") => rover::main(),
        Some("schelf") => schelf::main(),
        Some("terminal") => terminal::main(),
        Some("barometer") => barometer::main(),
        Some("disks") => disks::main(),
        Some("keyboards") => keyboards::main(),
        Some("terrarium") => terrarium::main(),
        _ => {
            eprintln!("{} isn't named after an app", program.display());
            std::process::exit(2)
        }
    }
}
