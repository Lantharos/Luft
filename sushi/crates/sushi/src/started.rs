const LIVE: &str = "rd.live.image";

pub fn from_stick() -> bool {
    std::fs::read_to_string("/proc/cmdline")
        .is_ok_and(|line| line.split_whitespace().any(|argument| argument == LIVE))
}
