use adler::{App, State, command};
use luft_software::http::missing;
use luft_software::system::system_packages;
use schelf_core::library::Source;

use super::super::library::Library;
use super::super::{lasting, preview};

/// Turns a service of a system package on or off.
#[command]
pub async fn set_service(
    app: App,
    library: State<Library>,
    key: String,
    unit: String,
    on: bool,
) -> Result<(), String> {
    preview::refuse()?;
    let package = library.find(&key)?;
    let has = package.services.iter().any(|service| service.unit == unit);
    if package.source != Source::System || !has {
        return Err(missing());
    }
    let changed = unit.clone();
    lasting(async move { system_packages::set_service(&changed, on).await }).await?;
    library.change(&app, &key, |package| {
        for service in &mut package.services {
            if service.unit == unit {
                service.on = on;
            }
        }
    });
    Ok(())
}
