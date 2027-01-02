use std::path::PathBuf;

use adler::{App, Event, State, Topic, command};
use disks_lib::images::{self, ChosenImage, Copying, ImageProgress, Imaging};
use disks_lib::permission::unless_declined;

/// The disk image that’s being saved or written, or was until just now.
pub static IMAGE: Topic<Option<ImageProgress>> = Topic::new("image");
/// Why a disk image couldn’t be saved or written to the end.
pub static IMAGE_FAILED: Event<String> = Event::new("image-failed");

pub fn manage(app: &App) {
    app.manage(Imaging::default());
}

/// Copies an image to its end, which the dialog that began it doesn’t wait for.
fn begin(app: App, copying: Result<Copying, String>) -> Result<bool, String> {
    let Some(copying) = unless_declined(copying)? else {
        return Ok(false);
    };
    adler::spawn(async move {
        let progress = app.clone();
        let copied = copying
            .run(move |now| progress.send(&IMAGE, &Some(now)))
            .await;
        if copied.is_err() {
            app.send(&IMAGE, &None);
        }
        if let Err(error) = unless_declined(copied) {
            app.emit(&IMAGE_FAILED, error);
        }
    });
    Ok(true)
}

/// Where images are saved unless somebody chooses another folder.
#[command]
pub fn image_folder() -> String {
    images::default_folder()
}

#[command]
pub async fn choose_image_folder(folder: PathBuf) -> Result<Option<String>, String> {
    images::choose_folder(&folder).await
}

#[command]
pub async fn choose_image() -> Result<Option<ChosenImage>, String> {
    images::choose().await
}

/// Begins to save a drive or a partition as a new file at `path`.
#[command]
pub async fn save_image(
    app: App,
    imaging: State<Imaging>,
    block: String,
    path: PathBuf,
) -> Result<bool, String> {
    begin(app, imaging.save(&block, &path).await)
}

/// Begins to put the image at `path` on a drive or a partition.
#[command]
pub async fn write_image(
    app: App,
    imaging: State<Imaging>,
    block: String,
    path: PathBuf,
) -> Result<bool, String> {
    begin(app, imaging.write(&block, &path).await)
}

/// Stops the image that’s being saved or written, and waits until that’s cleaned up.
#[command]
pub async fn stop_image(imaging: State<Imaging>) {
    imaging.stop().await;
}

/// Forgets an image that’s finished.
#[command]
pub fn dismiss_image(app: App) {
    app.send(&IMAGE, &None);
}
