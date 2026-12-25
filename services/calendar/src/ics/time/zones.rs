use std::collections::HashMap;
use std::sync::LazyLock;

/// Each line is a Windows zone and the IANA zone Unicode's CLDR pairs it with.
static ZONES: LazyLock<HashMap<&'static str, &'static str>> = LazyLock::new(|| {
    include_str!("../../../data/windows-zones.txt")
        .lines()
        .filter_map(|line| line.split_once('='))
        .collect()
});

/// The usual IANA zone a Windows name such as `W. Europe Standard Time` stands for.
pub fn iana(windows: &str) -> Option<&'static str> {
    ZONES.get(windows).copied()
}
