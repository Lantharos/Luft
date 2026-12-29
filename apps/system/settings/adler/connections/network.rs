use super::{decode, preview};
use crate::Sender;
use luft_app::portal::{self, FileChooser};
use luft_network::{
    self as network, actions, airplane, certificate, firewall, profile,
    vpn::{self, wireguard},
};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Clone)]
struct Events(Sender);
impl network::Observer for Events {
    fn changed(&self, network: network::Network) {
        self.0.send("settings.network", &network);
    }
    fn failed(&self, failure: network::Failure) {
        self.0.send("settings.network.failed", &failure);
    }
}

pub async fn observe(out: &Sender, scan: bool) -> Result<(), String> {
    let snapshot = network::subscribe(Events(out.clone()), scan && !preview()).await?;
    out.send("settings.network", &snapshot);
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Wifi(bool),
    Airplane(bool),
    Scan(String),
    Join(Box<actions::Join>),
    Activate(actions::Activate),
    Disconnect(String),
    Deactivate(String),
    Remove(String),
    Import,
    Keys,
    PublicKey(String),
    Add(wireguard::WireGuard),
    Preshared(wireguard::PresharedKey),
    Profile(String),
    ProfileSecret(String),
    Save(Box<profile::Save>),
    Certificate(certificate::Purpose),
    PostState,
    PostFolder { title: String, from: String },
    StartPairing,
    StopPairing,
    GetLocalsend,
    Firewall,
    FirewallDetails,
    Classify(firewall::Classify),
    OpenPort(firewall::OpenPort),
    ClosePort(firewall::OpenPort),
    AppAccess(firewall::ChangeAppAccess),
    ForgetApp(firewall::ForgetApp),
}

pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Wifi(enabled) => actions::set_wifi(enabled).await?,
        Airplane(enabled) => airplane::set(enabled).await?,
        Scan(device) => actions::scan(&device).await,
        Join(join) => actions::join(*join).await?,
        Activate(target) => actions::activate(target).await?,
        Disconnect(device) => actions::disconnect(&device).await?,
        Deactivate(active) => actions::deactivate(&active).await?,
        Remove(path) => network::remove(&path).await?,
        Import => return Ok(json!(vpn::import().await?)),
        Keys => return Ok(json!(wireguard::generate()?)),
        PublicKey(key) => return Ok(json!(wireguard::public_key(&key)?)),
        Add(config) => wireguard::add(config).await?,
        Preshared(key) => wireguard::set_preshared_key(key).await?,
        Profile(path) => return Ok(json!(profile::load(&path).await?)),
        ProfileSecret(path) => return Ok(json!(profile::secret(&path).await?)),
        Save(save) => profile::save(*save).await?,
        Certificate(purpose) => return Ok(json!(certificate::choose(purpose).await?)),
        PostState => return Ok(json!(settings_lib::post::state(luft_app::Empty {}).await?)),
        PostFolder { title, from } => {
            let chooser = FileChooser {
                title: &title,
                current_folder: (!from.is_empty()).then(|| std::path::Path::new(&from)),
                ..Default::default()
            };
            if let Some(uri) = chooser.open_folder().await? {
                let path = portal::uri_path(&uri)
                    .and_then(|path| path.into_os_string().into_string().ok())
                    .ok_or_else(String::new)?;
                return Ok(Value::String(path));
            }
        }
        StartPairing => {
            return Ok(json!(
                settings_lib::post::start_pairing(luft_app::Empty {}).await?
            ));
        }
        StopPairing => settings_lib::post::stop_pairing(luft_app::Empty {}).await?,
        GetLocalsend => settings_lib::post::get_localsend(luft_app::launch::Token { token: None })?,
        Firewall => return Ok(json!(firewall::read(luft_app::Empty {}).await?)),
        FirewallDetails => {
            let (rules, extensions) = tokio::join!(
                firewall::read(luft_app::Empty {}),
                settings_lib::extensions::list()
            );
            return Ok(json!({
                "rules": rules?,
                "extensions": extensions.ok(),
                "policy": luft_policy::Policy::load().firewall,
            }));
        }
        Classify(data) => firewall::classify(data).await?,
        OpenPort(data) => firewall::open_port(data).await?,
        ClosePort(data) => firewall::close_port(data).await?,
        AppAccess(data) => firewall::set_app_access(data).await?,
        ForgetApp(data) => firewall::forget_app(data).await?,
    };
    Ok(Value::Null)
}
