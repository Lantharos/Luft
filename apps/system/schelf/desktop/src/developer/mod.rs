mod actions;
mod answer;
mod reads;
mod shapes;

pub use answer::store_origin;
use sabine::SabineWindow;

pub fn register(window: SabineWindow) -> SabineWindow {
    actions::register(reads::register(window))
}
