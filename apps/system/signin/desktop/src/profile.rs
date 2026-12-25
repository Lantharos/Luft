use sabine_service::shared_browser_profile_paths;

const PARTITION: &str = "portal";

pub fn forget(app_id: &str) {
    let guest = format!(".guest-{PARTITION}");
    for pages in shared_browser_profile_paths(app_id) {
        if !pages.to_string_lossy().ends_with(&guest) {
            continue;
        }
        if let Err(error) = std::fs::remove_dir_all(&pages)
            && error.kind() != std::io::ErrorKind::NotFound
        {
            eprintln!(
                "The last sign-in's cookies couldn't be cleared from {}: {error}",
                pages.display()
            );
        }
    }
}
