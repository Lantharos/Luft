use adler::{Topic, command};
use setup_lib::contract::{InstallPlan, MovingBox, Regional, Survey};
use setup_lib::installer::{self, Account, InstallerState};
use setup_lib::network::firewall::NetworkType;
use zeroize::Zeroizing;

/// How installing stands.
pub static INSTALLER: Topic<InstallerState> = Topic::new("installer");

/// Looks at every drive, and at what the systems on them are set to.
#[command]
pub async fn survey() -> Result<Survey, String> {
    installer::survey().await
}

#[command]
pub async fn install(plan: InstallPlan) -> Result<(), String> {
    installer::install(plan).await
}

/// Opens what was packed in Windows with the code Meet Luft showed there.
#[command]
pub async fn open_moving_box(code: String) -> Result<MovingBox, String> {
    installer::open_moving_box(Zeroizing::new(code)).await
}

#[command]
pub async fn configure(regional: Regional) -> Result<(), String> {
    installer::configure(regional).await
}

#[command]
pub async fn create_account(account: Account) -> Result<(), String> {
    installer::create_account(account).await
}

/// Makes the computer its owner’s, which restarts it.
#[command]
pub async fn claim(regional: Regional, account: Account) -> Result<(), String> {
    installer::claim(regional, account).await
}

#[command]
pub async fn set_network_type(connection: String, kind: NetworkType) -> Result<(), String> {
    installer::set_network_type(connection, kind).await
}

#[command]
pub async fn finish_first_boot() -> Result<(), String> {
    installer::finish_first_boot().await
}

#[command]
pub async fn leave_to_owner() -> Result<(), String> {
    installer::leave_to_owner().await
}
