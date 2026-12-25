use std::collections::HashMap;
use std::sync::LazyLock;

struct Zones {
    iana: HashMap<&'static str, &'static str>,
    windows: HashMap<&'static str, &'static str>,
}

/// Each line is a Windows zone and the IANA zones it stands for, the usual one
/// first, as Unicode's CLDR pairs them.
static ZONES: LazyLock<Zones> = LazyLock::new(|| {
    let mut zones = Zones {
        iana: HashMap::new(),
        windows: HashMap::new(),
    };
    for (windows, names) in include_str!("../../../data/windows-zones.txt")
        .lines()
        .filter_map(|line| line.split_once('='))
    {
        for (index, name) in names.split(' ').enumerate() {
            if index == 0 {
                zones.iana.insert(windows, name);
            }
            zones.windows.insert(name, windows);
        }
    }
    zones
});

/// The usual IANA zone a Windows name such as `W. Europe Standard Time` stands for.
pub fn iana(windows: &str) -> Option<&'static str> {
    ZONES.iana.get(windows).copied()
}

/// The Windows name of an IANA zone, which Outlook knows every zone by.
pub fn windows(iana: &str) -> Option<&'static str> {
    ZONES.windows.get(iana).copied()
}
