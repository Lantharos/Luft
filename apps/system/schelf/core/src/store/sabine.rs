use sabine_service::{SabineService, SabineVersion, SystemCompatibility};

/// What the Sabine on this computer runs.
pub fn installed() -> SystemCompatibility {
    sabine_service::installed_system_compatibility()
}

/// Whether a Sabine like `sabine` runs an app built for `app`, as it is or
/// once it installs the newer Sabine the app needs.
pub fn runs(sabine: SystemCompatibility, app: SabineVersion) -> bool {
    sabine.accepts(app) || sabine.predates(app)
}

/// Whether the Sabine on this computer won't run the app it installed as
/// `local`.
pub fn refuses(local: &str) -> bool {
    SabineService::new(sabine_runtime::sabine_data_dir())
        .app(local)
        .is_ok_and(|app| !runs(installed(), app.manifest.sabine))
}
