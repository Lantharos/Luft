use std::path::Path;

use sabine::{CommandError, CommandRequest, CommandResponse, CommandResult, SabineWindow};

use crate::library::{disk, resolve};

fn param<'a>(command: &'a CommandRequest, name: &str) -> Result<&'a str, CommandError> {
    command.params[name]
        .as_str()
        .ok_or_else(|| CommandError::new(format!("`{name}` is missing")))
}

fn inside(command: &CommandRequest) -> Result<std::path::PathBuf, CommandError> {
    resolve(param(command, "path")?).map_err(CommandError::new)
}

fn body(command: &CommandRequest) -> &[u8] {
    command.body.as_deref().unwrap_or_default()
}

fn done(result: Result<(), String>) -> CommandResult {
    result.map_err(CommandError::new)?;
    Ok(CommandResponse::json(serde_json::Value::Null))
}

fn read(command: CommandRequest) -> CommandResult {
    let bytes = disk::read(&inside(&command)?).map_err(CommandError::new)?;
    Ok(CommandResponse::bytes(bytes))
}

fn append(command: CommandRequest) -> CommandResult {
    done(disk::append(&inside(&command)?, body(&command)))
}

fn replace(command: CommandRequest) -> CommandResult {
    done(disk::replace(&inside(&command)?, body(&command)))
}

fn export(command: CommandRequest) -> CommandResult {
    let path = Path::new(param(&command, "path")?);
    if !path.is_absolute() {
        return Err(CommandError::new("Exports go to a full path"));
    }
    done(disk::replace(path, body(&command)))
}

fn read_outside(command: CommandRequest) -> CommandResult {
    let path = Path::new(param(&command, "path")?);
    let bytes = std::fs::read(path).map_err(|error| CommandError::new(error.to_string()))?;
    Ok(CommandResponse::bytes(bytes))
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .bridge_handler("file_read", read)
        .bridge_handler("file_append", append)
        .bridge_handler("file_replace", replace)
        .bridge_handler("file_export", export)
        .bridge_handler("file_read_outside", read_outside)
}
