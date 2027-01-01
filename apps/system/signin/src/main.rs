mod network;

use luft_dbus::runtime;
use luft_sandbox::App;

use network::Network;

const ID: &str = "com.lantharos.signin";
const HELIUM: &str = "/usr/share/luft/preinstall/net.imput.helium.AppImage";
/// Opens the page's other windows without tabs, like the first.
const WINDOWS: &str = "/usr/share/luft/chromium/signin";
/// Opens the page over HTTP as asked, the only way the network can answer
/// in its place.
const PLAIN_HTTP: &str = "--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable";

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let code = luft_sandbox::inside(&arguments).unwrap_or_else(|| match sign_in() {
        Ok(code) => code,
        Err(error) => {
            eprintln!("The network's sign-in page couldn't open: {error}");
            1
        }
    });
    std::process::exit(code);
}

fn sign_in() -> Result<i32, String> {
    let (network, page) = runtime::block_on(async {
        let network = Network::find().await?;
        let page = network.page().await?;
        Ok((network, page))
    })
    .map_err(|error: zbus::Error| error.to_string())?;
    let Some(page) = page else {
        return Ok(0);
    };
    luft_sandbox::quit(ID)?;
    runtime::spawn(async move {
        network.online().await;
        if let Err(error) = luft_sandbox::quit(ID) {
            eprintln!("The sign-in window couldn't close: {error}");
        }
    });
    luft_sandbox::visit(
        &App {
            id: ID.into(),
            name: "Network Sign-In".into(),
            image: HELIUM.into(),
            chromium: true,
        },
        vec![
            "--no-first-run".into(),
            "--no-default-browser-check".into(),
            "--password-store=basic".into(),
            "--window-size=980,720".into(),
            PLAIN_HTTP.into(),
            format!("--load-extension={WINDOWS}"),
            format!("--app={page}"),
        ],
    )
}
