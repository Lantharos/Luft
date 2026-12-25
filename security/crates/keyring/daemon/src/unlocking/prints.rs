use std::time::Duration;

use zbus::OwnedObjectPath;

const FPRINTD: &str = "net.reactivated.Fprint";
const ANSWER_TIMEOUT: Duration = Duration::from_secs(3);

pub async fn enrolled() -> bool {
    tokio::time::timeout(ANSWER_TIMEOUT, ask())
        .await
        .unwrap_or(false)
}

async fn ask() -> bool {
    let Ok(system) = luft_dbus::system().await else {
        return false;
    };
    let devices = system
        .call_method(
            Some(FPRINTD),
            "/net/reactivated/Fprint/Manager",
            Some("net.reactivated.Fprint.Manager"),
            "GetDevices",
            &(),
        )
        .await
        .and_then(|reply| reply.body().deserialize::<Vec<OwnedObjectPath>>());
    for device in devices.unwrap_or_default() {
        let fingers = system
            .call_method(
                Some(FPRINTD),
                device.as_str(),
                Some("net.reactivated.Fprint.Device"),
                "ListEnrolledFingers",
                &("",),
            )
            .await
            .and_then(|reply| reply.body().deserialize::<Vec<String>>());
        if fingers.is_ok_and(|fingers| !fingers.is_empty()) {
            return true;
        }
    }
    false
}
