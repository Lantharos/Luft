const FACTS: &str = "/usr/share/luft/release";

/// What the image's build wrote about where Luft is: whether it's still early, which the
/// owner decides.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct ReleaseFacts {
    pub early: bool,
}

impl ReleaseFacts {
    pub fn of_this_system() -> Self {
        Self::parse(&std::fs::read_to_string(FACTS).unwrap_or_default())
    }

    fn parse(text: &str) -> Self {
        Self {
            early: text.lines().any(|line| line.trim() == "early=true"),
        }
    }
}
