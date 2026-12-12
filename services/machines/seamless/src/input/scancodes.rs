//! Linux key codes as the scan codes a PC keyboard sends, which Windows
//! turns into keys with its own layout.

/// The scan code of a key and whether it's one of the extended keys,
/// or `None` for keys Windows shouldn't get.
pub fn scancode(key: u32) -> Option<(u16, bool)> {
    let plain = |code: u16| Some((code, false));
    let extended = |code: u16| Some((code, true));
    match key {
        1..=88 => plain(key as u16),
        89 => plain(0x73),
        92 => plain(0x79),
        93 => plain(0x70),
        94 => plain(0x7b),
        96 => extended(0x1c),
        97 => extended(0x1d),
        98 => extended(0x35),
        99 => extended(0x37),
        100 => extended(0x38),
        102 => extended(0x47),
        103 => extended(0x48),
        104 => extended(0x49),
        105 => extended(0x4b),
        106 => extended(0x4d),
        107 => extended(0x4f),
        108 => extended(0x50),
        109 => extended(0x51),
        110 => extended(0x52),
        111 => extended(0x53),
        113 => extended(0x20),
        114 => extended(0x2e),
        115 => extended(0x30),
        117 => plain(0x59),
        121 => plain(0x7e),
        122 => plain(0x72),
        123 => plain(0x71),
        124 => plain(0x7d),
        127 => extended(0x5d),
        163 => extended(0x19),
        164 => extended(0x22),
        165 => extended(0x10),
        166 => extended(0x24),
        183..=193 => plain(0x64 + (key - 183) as u16),
        194 => plain(0x76),
        _ => None,
    }
}

/// Keys that don't repeat while held.
pub fn is_modifier(key: u32) -> bool {
    matches!(key, 29 | 42 | 54 | 56 | 58 | 69 | 70 | 97 | 100 | 125 | 126)
}
