use sabine::{CommandError, CommandRequest, TypedRequest, WindowId};
use serde::de::DeserializeOwned;
use specta::datatype::DataType;
use specta::{Type, Types};

/// A command's params and the window whose page sent them.
pub struct Placed<T> {
    pub window: WindowId,
    pub params: T,
}

impl<T: DeserializeOwned + Type> TypedRequest for Placed<T> {
    const BODY: bool = false;

    fn params_definition(types: &mut Types) -> DataType {
        T::definition(types)
    }

    fn from_command(command: CommandRequest) -> Result<Self, CommandError> {
        let window = command
            .window
            .ok_or_else(|| CommandError::new("only a window's page can show a machine"))?;
        let params = serde_json::from_value(command.params)
            .map_err(|error| CommandError::new(format!("invalid bridge params: {error}")))?;
        Ok(Self { window, params })
    }
}
