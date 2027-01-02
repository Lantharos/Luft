pub mod audio;
pub mod cursors;
pub mod dictation;
pub mod displays;
pub mod keyboard;
pub mod power;
pub mod printers;
pub mod shortcuts;
mod sounds;
pub mod tablets;

use adler::Builder;

pub fn devices(app: Builder) -> Builder {
    app.plugin(displays::displays)
        .plugin(audio::audio)
        .plugin(sounds::sounds)
        .plugin(power::power)
        .plugin(keyboard::keyboard)
        .plugin(shortcuts::shortcuts)
        .plugin(dictation::dictation)
        .plugin(tablets::tablets)
        .plugin(cursors::cursors)
        .plugin(printers::printers)
}
