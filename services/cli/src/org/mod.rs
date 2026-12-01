mod folder;

use std::path::Path;

use luft_dbus_macros::introspect;
use luft_organization::Enrollment;
use serde_json::json;
use zbus::proxy;

use crate::bus;
use crate::cli::OrgAction;
use crate::failure::{Failure, Outcome};
use crate::output::{Output, table};

#[introspect]
#[proxy(
    interface = "com.lantharos.Organization1",
    default_service = "com.lantharos.Organization1",
    default_path = "/com/lantharos/Organization1"
)]
trait Organization {
    #[zbus(allow_interactive_auth)]
    fn join(&self, enrollment: &str) -> zbus::Result<()>;

    #[zbus(allow_interactive_auth)]
    fn leave(&self, release: &str) -> zbus::Result<()>;

    #[zbus(property)]
    fn name(&self) -> zbus::Result<String>;

    #[zbus(property)]
    fn address(&self) -> zbus::Result<String>;

    #[zbus(property)]
    fn key(&self) -> zbus::Result<String>;

    #[zbus(property)]
    fn serial(&self) -> zbus::Result<u64>;

    #[zbus(property)]
    fn computer(&self) -> zbus::Result<String>;
}

pub fn run(action: Option<OrgAction>, output: Output) -> Outcome {
    match action {
        None => show(output),
        Some(OrgAction::Join { enrollment }) => join(&enrollment, output),
        Some(OrgAction::Leave { release }) => leave(&release, output),
        Some(OrgAction::New {
            name,
            address,
            folder,
        }) => folder::new(&name, &address, folder, output),
        Some(OrgAction::Sign { release, folder }) => folder::sign(&folder, release, output),
        Some(OrgAction::Rotate { folder }) => folder::rotate(&folder, output),
        Some(OrgAction::Stick { drive, folder }) => folder::stick(&folder, drive, output),
    }
}

pub fn refused(error: luft_organization::Error) -> Failure {
    Failure::invalid(error.to_string())
}

fn failed(error: zbus::Error) -> Failure {
    Failure::failed(luft_dbus::explain(&error))
}

async fn organization() -> Outcome<OrganizationProxy<'static>> {
    OrganizationProxy::new(bus::system().await?)
        .await
        .map_err(failed)
}

fn show(output: Output) -> Outcome {
    let (name, address, key, serial, computer) = bus::block_on(async {
        let organization = organization().await?;
        Ok::<_, Failure>((
            organization.name().await.map_err(failed)?,
            organization.address().await.map_err(failed)?,
            organization.key().await.map_err(failed)?,
            organization.serial().await.map_err(failed)?,
            organization.computer().await.map_err(failed)?,
        ))
    })??;
    let value = json!({ "name": name, "address": address, "key": key, "serial": serial, "computer": computer });
    output.show(&value, || {
        if name.is_empty() {
            format!(
                "This computer doesn't belong to an organization.\n\n{}",
                table([("Computer", computer.clone())])
            )
        } else {
            table([
                ("Organization", name.clone()),
                ("Policy from", address.clone()),
                ("Key", key.clone()),
                ("Serial", serial.to_string()),
                ("Computer", computer.clone()),
            ])
        }
    })
}

fn enrollment_text(enrollment: &str) -> Outcome<String> {
    let file = Path::new(enrollment);
    if file.exists() {
        return Ok(std::fs::read_to_string(file)?);
    }
    let address = luft_organization::address(enrollment).map_err(refused)?;
    luft_organization::fetch(&address).map_err(|error| Failure::unavailable(error.to_string()))
}

fn join(enrollment: &str, output: Output) -> Outcome {
    let text = enrollment_text(enrollment)?;
    let name = Enrollment::read(&text).map_err(refused)?.name;
    bus::block_on(async { organization().await?.join(&text).await.map_err(failed) })??;
    output.show(&json!({ "joined": name }), || {
        format!("This computer belongs to {name} now and follows its policy.")
    })
}

fn leave(release: &Path, output: Output) -> Outcome {
    let text = std::fs::read_to_string(release)?;
    bus::block_on(async { organization().await?.leave(&text).await.map_err(failed) })??;
    output.show(&json!({ "left": true }), || {
        "This computer left its organization.".to_owned()
    })
}
