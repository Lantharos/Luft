use adler::{App, Channel, State, Topic, command};
use disks_lib::Place;
use disks_lib::plan::{self, Carried, InterruptedMove, MoveProgress, Plan, PlanProgress, Stop};

use super::done;

/// The moves that were cut short and can be finished.
pub static INTERRUPTED: Topic<Vec<InterruptedMove>> = Topic::new("interrupted");

pub fn manage(app: &App) {
    app.manage(Stop::default());
}

/// Makes the changes of a plan one after another.
#[command]
pub async fn carry_out(
    stop: State<Stop>,
    plan: Plan,
    progress: Channel<PlanProgress>,
) -> Result<Carried, String> {
    plan::carry_out(plan, &stop, move |now| progress.send(now)).await
}

/// Stops the partition that’s being copied.
#[command]
pub fn stop_copy(stop: State<Stop>) {
    stop.now();
}

/// The block of the partition that starts at a place, if there’s one.
#[command]
pub async fn partition_at(place: Place) -> Option<String> {
    plan::partition_at(&place).await
}

/// Finishes a move that was cut short.
#[command]
pub async fn finish_move(id: String, progress: Channel<MoveProgress>) -> Result<bool, String> {
    done(plan::finish_move(&id, move |now| progress.send(now)).await)
}
