mod cache;
pub mod choose;
pub mod focus;
pub mod library;
mod saliency;
pub mod thumbnail;

use luft_app::Empty;
use luft_app::portal::{self, Filter};
use luft_i18n::t;

use cache::failed;

use crate::L10N;

pub async fn add_wallpapers(Empty {}: Empty) -> Result<(), String> {
    let title = t!(L10N, "desktop-wallpaper-add-title");
    let filter = t!(L10N, "desktop-wallpaper-add-filter");
    let chosen = portal::open_files(
        &title,
        Filter {
            name: &filter,
            patterns: library::extensions()
                .map(|extension| format!("*.{extension}"))
                .collect(),
        },
    )
    .await?;
    tokio::task::spawn_blocking(move || library::add(&chosen))
        .await
        .map_err(failed)?
}
