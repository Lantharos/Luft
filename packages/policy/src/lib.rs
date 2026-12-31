mod check;
#[cfg(feature = "follow")]
mod follow;
mod keys;
mod load;

use serde::{Deserialize, Serialize};
use specta::Type;

pub use check::{check, leave_out_mistakes};
#[cfg(feature = "follow")]
pub use follow::Follow;
pub use keys::*;
pub use load::{Decided, Explained, IMAGE, LOCAL, SECRETS};

/// The settings an organization decided for its computers. A value left out stays the
/// person's choice; one given is applied by the service that owns the setting, which refuses
/// to change it.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct Policy {
    pub organization: OrganizationPolicy,
    pub screen_lock: ScreenLockPolicy,
    pub updates: SystemUpdatesPolicy,
    pub firewall: FirewallPolicy,
    pub software: SoftwarePolicy,
    pub developer: DeveloperPolicy,
    pub extensions: ExtensionsPolicy,
    pub encryption: EncryptionPolicy,
    pub accounts: AccountsPolicy,
    pub remote_login: RemoteLoginPolicy,
    pub nearby_sharing: NearbySharingPolicy,
    pub crash_reports: CrashReportsPolicy,
    pub sign_in: SignInPolicy,
    pub usb: UsbPolicy,
    pub erase: ErasePolicy,
    pub devices: DevicesPolicy,
    pub screen_capture: ScreenCapturePolicy,
    pub network: NetworkPolicy,
    pub certificates: CertificatesPolicy,
    pub printers: Vec<ManagedPrinter>,
    pub appearance: AppearancePolicy,
    pub region: RegionPolicy,
    pub settings: SettingsPolicy,
    pub apps: AppsPolicy,
    pub kiosk: KioskPolicy,
    pub one_app: OneAppPolicy,
}

/// What a service answers when a call would change a setting the policy decides.
pub const MANAGED: &str = "Your organization manages this setting.";
