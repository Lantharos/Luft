use gio::glib::VariantTy;
use gio::prelude::*;

const ROOF: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Shortcuts";
const SHORTCUTS: &str = "com.lantharos.Roof.Shortcuts";
const NO_TIMEOUT: i32 = i32::MAX;

pub type Recorded = Vec<(String, Vec<String>)>;

pub async fn allow(
    connection: &gio::DBusConnection,
    request: &str,
    app_id: &str,
    shortcuts: Vec<(String, String)>,
) -> anyhow::Result<bool> {
    let reply = connection
        .call_future(
            Some(ROOF),
            PATH,
            SHORTCUTS,
            "Allow",
            Some(&(request, app_id, shortcuts).to_variant()),
            Some(VariantTy::new("(b)")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    let (allowed,) = reply.get::<(bool,)>().expect("the reply type was checked");
    Ok(allowed)
}

pub async fn record(
    connection: &gio::DBusConnection,
    app_id: &str,
    shortcuts: Vec<(String, String, Vec<String>)>,
    unavailable: Vec<String>,
) -> anyhow::Result<Option<Recorded>> {
    let reply = connection
        .call_future(
            Some(ROOF),
            PATH,
            SHORTCUTS,
            "Record",
            Some(&(app_id, shortcuts, unavailable).to_variant()),
            Some(VariantTy::new("(ba(sas))")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    let (saved, recorded) = reply
        .get::<(bool, Recorded)>()
        .expect("the reply type was checked");
    Ok(saved.then_some(recorded))
}

pub fn cancel(connection: &gio::DBusConnection, request: &str) {
    connection.call(
        Some(ROOF),
        PATH,
        SHORTCUTS,
        "Cancel",
        Some(&(request,).to_variant()),
        None,
        gio::DBusCallFlags::NO_AUTO_START,
        -1,
        gio::Cancellable::NONE,
        |_| {},
    );
}
