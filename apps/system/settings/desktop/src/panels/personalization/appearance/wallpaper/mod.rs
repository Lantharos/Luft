mod cache;
pub mod focus;
mod saliency;
mod thumbnail;

use luft_app::Commands;
use sabine::SabineWindow;

pub fn register(window: SabineWindow) -> SabineWindow {
    window.command("appearance_thumbnail", thumbnail::thumbnail)
}
