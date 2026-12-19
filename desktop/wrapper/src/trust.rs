use zbus::Connection;

async fn tell(method: &str) {
    let told = async {
        Connection::system()
            .await?
            .call_method(
                Some("com.lantharos.Trust1"),
                "/com/lantharos/Trust1",
                Some("com.lantharos.Trust1"),
                method,
                &(),
            )
            .await
    };
    if let Err(error) = told.await {
        eprintln!("Couldn't tell trustd {method}: {error}");
    }
}

pub async fn desktop_held() {
    tell("DesktopHeld").await;
}

pub async fn desktop_failed() {
    tell("DesktopFailed").await;
}
