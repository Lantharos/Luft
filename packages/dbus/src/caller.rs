use zbus::Connection;
use zbus::fdo::DBusProxy;
use zbus::message::Header;
use zbus::names::BusName;

/// The account the sender of a message runs as.
pub async fn uid(connection: &Connection, header: &Header<'_>) -> zbus::Result<Option<u32>> {
    let Some(sender) = header.sender() else {
        return Ok(None);
    };
    Ok(DBusProxy::new(connection)
        .await?
        .get_connection_credentials(BusName::Unique(sender.to_owned()))
        .await?
        .unix_user_id())
}
