use std::path::PathBuf;

#[derive(Clone, Copy)]
pub enum Handed {
    Existing,
    New,
}

/// The `paths` a person handed over, with every one an app Sabine holds to its declaration
/// can't use itself replaced by where the document portal shows it.
#[cfg(feature = "sabine")]
pub async fn within_reach(paths: Vec<PathBuf>, handed: Handed) -> Result<Vec<PathBuf>, String> {
    use sabine::documents;
    let handed = match handed {
        Handed::Existing => documents::Handed::Existing,
        Handed::New => documents::Handed::New,
    };
    documents::within_reach(paths, handed).await
}

#[cfg(not(feature = "sabine"))]
pub async fn within_reach(paths: Vec<PathBuf>, _: Handed) -> Result<Vec<PathBuf>, String> {
    Ok(paths)
}
