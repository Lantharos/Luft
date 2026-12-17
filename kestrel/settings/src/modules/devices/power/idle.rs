const WARNING_GAP: u32 = 30;

#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub enum Action {
    Blank,
    Suspend,
    Shutdown,
    Hibernate,
    Interactive,
    #[default]
    Nothing,
    Logout,
}

impl Action {
    pub fn named(name: &str) -> Self {
        match name {
            "blank" => Self::Blank,
            "suspend" => Self::Suspend,
            "shutdown" => Self::Shutdown,
            "hibernate" => Self::Hibernate,
            "interactive" => Self::Interactive,
            "logout" => Self::Logout,
            _ => Self::Nothing,
        }
    }

    pub fn inhibitors(self) -> u32 {
        const LOGOUT: u32 = 1;
        const SUSPEND: u32 = 4;
        const IDLE: u32 = 8;
        match self {
            Self::Blank | Self::Shutdown | Self::Interactive => IDLE,
            Self::Suspend | Self::Hibernate => SUSPEND,
            Self::Logout => LOGOUT,
            Self::Nothing => 0,
        }
    }

    pub fn warns(self) -> bool {
        matches!(self, Self::Logout | Self::Suspend | Self::Hibernate)
    }

    pub fn sleeps(self) -> bool {
        matches!(self, Self::Suspend | Self::Hibernate)
    }
}

#[derive(Clone, Copy, Default, PartialEq)]
pub struct Schedule {
    pub action: Action,
    pub act: u32,
    pub warn: u32,
}

impl Schedule {
    pub fn new(
        action: Action,
        act: u32,
        warn_before_sleeping: bool,
        screen_off_delay: u32,
    ) -> Self {
        let mut warn = 0;
        if warn_before_sleeping && action.warns() && act > 1 {
            warn = act / 2;
            if warn == screen_off_delay / 2 {
                warn = if warn > WARNING_GAP {
                    warn - WARNING_GAP
                } else {
                    warn / 2
                };
            }
            warn = warn.max(1);
        }
        Self { action, act, warn }
    }
}
