use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct NetworkPolicy {
    pub wifi: Vec<ManagedWifi>,
    pub profiles: Vec<ManagedConnection>,
}

/// A Wi-Fi network every computer joins, open or with a password.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct ManagedWifi {
    pub name: String,
    #[serde(skip_serializing)]
    pub password: Option<String>,
    pub hidden: bool,
}

/// Any other connection, such as a VPN or a Wi-Fi network that signs in with a certificate,
/// as a NetworkManager keyfile.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct ManagedConnection {
    pub name: String,
    #[serde(skip_serializing)]
    pub keyfile: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct CertificatesPolicy {
    /// Certificate authorities every computer trusts, in PEM.
    pub authorities: Vec<String>,
}

/// A printer added on every computer, by its address, such as `ipp://printer.example/ipp/print`.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct ManagedPrinter {
    pub name: String,
    pub address: String,
}
