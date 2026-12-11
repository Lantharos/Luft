pub const MIB: u64 = 1 << 20;
pub const GIB: u64 = 1 << 30;
pub const ALIGNMENT: u64 = MIB;
pub const SMALLEST_SYSTEM: u64 = 32 * GIB;
pub const STARTUP_PARTITION: u64 = 2 * GIB;
pub const SMALLEST_SHARED_ESP: u64 = GIB;
#[cfg(target_os = "windows")]
pub const BOX_CLUSTER: u64 = 4096;
const WINDOWS_HEADROOM: u64 = 20 * GIB;
#[cfg(target_os = "windows")]
const SMALLEST_START: u64 = 512 * MIB;
#[cfg(target_os = "windows")]
const START_SPARE: u64 = 64 * MIB;
#[cfg(target_os = "windows")]
const LIVE_SPARE: u64 = GIB;
#[cfg(target_os = "windows")]
const BOX_SPARE: u64 = 128 * MIB;

pub fn align_up(bytes: u64) -> u64 {
    bytes.div_ceil(ALIGNMENT) * ALIGNMENT
}

pub fn align_down(bytes: u64) -> u64 {
    bytes / ALIGNMENT * ALIGNMENT
}

pub fn smallest_windows(used: u64, supported: u64) -> u64 {
    align_up((used + WINDOWS_HEADROOM.max(used / 10)).max(supported))
}

pub fn smallest_luft(esp_size: u64) -> u64 {
    if esp_size < SMALLEST_SHARED_ESP {
        SMALLEST_SYSTEM + STARTUP_PARTITION
    } else {
        SMALLEST_SYSTEM
    }
}

#[cfg(target_os = "windows")]
pub fn start(files: u64) -> u64 {
    align_up(files + files / 10 + START_SPARE).max(SMALLEST_START)
}

#[cfg(target_os = "windows")]
pub fn live(files: u64) -> u64 {
    align_up(files + LIVE_SPARE)
}

#[cfg(target_os = "windows")]
pub fn moving_box(files: u64, bytes: u64) -> u64 {
    let clusters = bytes.div_ceil(BOX_CLUSTER) + files;
    align_up(clusters * BOX_CLUSTER + bytes / 100 + BOX_SPARE)
}
