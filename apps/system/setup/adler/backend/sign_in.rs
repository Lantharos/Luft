use adler::{Channel, Topic, command};
use setup_lib::key_drives::{self, KeyDrive};
use setup_lib::sign_in::{self, EnrollProgress, Fingerprints, FoundSecurityKey, SignInChange};
use setup_lib::trust;

/// The USB drives a recovery key can go on.
pub static KEY_DRIVES: Topic<[KeyDrive]> = Topic::new("key-drives");

/// Makes a new recovery key.
#[command]
pub async fn recovery_key() -> Result<String, String> {
    trust::recovery_key().await
}

/// Prints the key, unless the person decides not to.
#[command]
pub async fn print_key(key: String) -> Result<bool, String> {
    trust::print_key(&key).await
}

/// Writes the key on a drive.
#[command]
pub async fn save_key(key: String, block: String) -> Result<(), String> {
    key_drives::save(&key, &block).await
}

#[command]
pub async fn fingerprints() -> Result<Option<Fingerprints>, String> {
    sign_in::fingerprints().await
}

/// Has the reader learn a finger, and says how each touch went.
#[command]
pub async fn add_fingerprint(
    finger: String,
    progress: Channel<EnrollProgress>,
) -> Result<(), String> {
    sign_in::add_fingerprint(&finger, |touch| progress.send(touch)).await
}

#[command]
pub async fn stop_fingerprint() -> Result<(), String> {
    sign_in::stop_fingerprint().await
}

/// Waits until a security key is plugged in.
#[command]
pub async fn wait_for_security_key() -> Result<FoundSecurityKey, String> {
    sign_in::wait_for_key().await
}

/// Adds the security key, and says each time it wants to be touched.
#[command]
pub async fn add_security_key(pin: String, touch: Channel<u32>) -> Result<SignInChange, String> {
    sign_in::add_security_key(pin, |left| touch.send(left)).await
}
