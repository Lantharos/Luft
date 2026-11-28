use std::time::Duration;

use crate::battery::Reading;

pub const LOWEST_LEVEL: f64 = 5.0;
const HOUR: f64 = 60.0 * 60.0;
const ASSUMED_DRAIN: f64 = 2.0;
const SHORTEST_MEASUREMENT: Duration = Duration::from_secs(60 * 60);
const SOONEST_CHECK: Duration = Duration::from_secs(10 * 60);
const LATEST_CHECK: Duration = Duration::from_secs(24 * 60 * 60);
const ALARM_SLACK: Duration = Duration::from_secs(60);
const WAKES_EARLY_BY: Duration = Duration::from_secs(3);

#[derive(Debug, PartialEq)]
pub enum Step {
    SleepFor(Duration),
    PowerOff,
}

pub fn woken_by_alarm(due: Duration, now: Duration) -> bool {
    now + WAKES_EARLY_BY >= due && now <= due + ALARM_SLACK
}

/// When to wake a sleeping computer to look at its battery, from how fast
/// it drains while asleep: halfway to the lowest level at that pace, so a
/// faster drain is caught well before it runs flat.
pub struct Plan {
    drain: f64,
    learned: bool,
    last: Option<(Duration, f64)>,
}

impl Plan {
    /// `drain` is what an earlier sleep measured, in percent per hour.
    pub fn start(now: Duration, reading: Reading, drain: Option<f64>) -> (Self, Duration) {
        let mut plan = Self {
            drain: drain.unwrap_or(ASSUMED_DRAIN),
            learned: false,
            last: None,
        };
        let first = match plan.next(now, reading) {
            Step::SleepFor(wait) => wait,
            Step::PowerOff => SOONEST_CHECK,
        };
        (plan, first)
    }

    pub fn woke(&mut self, now: Duration, reading: Reading) -> Step {
        self.measure(now, reading);
        self.next(now, reading)
    }

    /// A drain measured during this sleep, worth remembering for the next.
    pub fn learned(&self) -> Option<f64> {
        self.learned.then_some(self.drain)
    }

    fn measure(&mut self, now: Duration, reading: Reading) {
        let Some((then, before)) = self.last else {
            return;
        };
        let elapsed = now.saturating_sub(then);
        if !reading.on_battery || elapsed < SHORTEST_MEASUREMENT {
            return;
        }
        let dropped = (before - reading.level).max(1.0);
        self.drain = dropped / (elapsed.as_secs_f64() / HOUR);
        self.learned = true;
    }

    fn next(&mut self, now: Duration, reading: Reading) -> Step {
        if reading.on_battery && reading.level <= LOWEST_LEVEL {
            return Step::PowerOff;
        }
        self.last = reading.on_battery.then_some((now, reading.level));
        let hours_left = (reading.level - LOWEST_LEVEL).max(0.0) / self.drain;
        let wait = Duration::from_secs_f64(hours_left / 2.0 * HOUR);
        Step::SleepFor(wait.clamp(SOONEST_CHECK, LATEST_CHECK))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hours(count: u64) -> Duration {
        Duration::from_secs(count * 60 * 60)
    }

    fn battery(level: f64) -> Reading {
        Reading {
            on_battery: true,
            level,
        }
    }

    fn plugged_in(level: f64) -> Reading {
        Reading {
            on_battery: false,
            level,
        }
    }

    #[test]
    fn a_wake_well_before_or_long_after_the_alarm_is_a_person() {
        assert!(woken_by_alarm(hours(1), hours(1)));
        assert!(woken_by_alarm(hours(1), hours(1) - WAKES_EARLY_BY));
        assert!(woken_by_alarm(hours(1), hours(1) + ALARM_SLACK));
        assert!(!woken_by_alarm(hours(1), hours(9)));
        assert!(!woken_by_alarm(hours(2), hours(1)));
    }

    #[test]
    fn a_computer_that_barely_drains_is_left_asleep_for_a_day() {
        let (mut plan, first) = Plan::start(Duration::ZERO, battery(99.0), Some(0.3));
        assert_eq!(first, LATEST_CHECK);
        assert_eq!(
            plan.woke(LATEST_CHECK, battery(92.0)),
            Step::SleepFor(LATEST_CHECK)
        );
        assert_eq!(plan.learned(), Some(7.0 / 24.0));
    }

    #[test]
    fn checks_sooner_as_the_battery_drains_faster() {
        let (mut plan, first) = Plan::start(Duration::ZERO, battery(80.0), None);
        assert_eq!(first, Duration::from_secs_f64(75.0 / 2.0 / 2.0 * HOUR));
        assert_eq!(
            plan.woke(hours(4), battery(40.0)),
            Step::SleepFor(Duration::from_secs(105 * 60))
        );
        assert_eq!(
            plan.woke(hours(5), battery(8.0)),
            Step::SleepFor(SOONEST_CHECK)
        );
        assert_eq!(
            plan.woke(hours(5) + SOONEST_CHECK, battery(5.0)),
            Step::PowerOff
        );
    }

    #[test]
    fn plans_from_the_drain_while_plugged_in_without_measuring_it() {
        let (mut plan, first) = Plan::start(Duration::ZERO, plugged_in(100.0), Some(1.0));
        assert_eq!(first, LATEST_CHECK);
        assert_eq!(
            plan.woke(hours(24), battery(100.0)),
            Step::SleepFor(LATEST_CHECK)
        );
        assert_eq!(plan.learned(), None);
    }

    #[test]
    fn checks_soon_when_sleeping_on_an_almost_empty_battery() {
        let (mut plan, first) = Plan::start(Duration::ZERO, battery(4.0), None);
        assert_eq!(first, SOONEST_CHECK);
        assert_eq!(plan.woke(SOONEST_CHECK, battery(4.0)), Step::PowerOff);
    }
}
