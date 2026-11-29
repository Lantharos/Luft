use luft_app::Events;
use sabine::{SabineResult, SabineWindow};

fn main() -> SabineResult<()> {
    luft_security_keys::register(SabineWindow::new(), &Events::default(), |_| {
        std::future::ready(Err(zbus::Error::Unsupported))
    })
    .launch()
    .map(drop)
}
