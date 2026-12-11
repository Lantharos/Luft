pub const ALIGNMENT: u64 = 1 << 20;
const GIB: u64 = 1 << 30;
const WINDOWS_HEADROOM: u64 = 20 * GIB;

pub fn align_down(bytes: u64) -> u64 {
    bytes / ALIGNMENT * ALIGNMENT
}

pub fn align_up(bytes: u64) -> u64 {
    bytes.div_ceil(ALIGNMENT) * ALIGNMENT
}

pub fn smallest_windows(used: u64, size: u64) -> u64 {
    align_up(used + WINDOWS_HEADROOM.max(used / 10)).min(size)
}

pub fn room_for_luft(windows_size: u64, smallest_windows: u64) -> u64 {
    align_down(windows_size.saturating_sub(smallest_windows))
}
