use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

use sabine::{CommandError, CommandRequest, CommandResponse, CommandResult, SabineWindow};

use crate::library::{disk, resolve};

static ALLOWED_READ: LazyLock<Mutex<HashSet<PathBuf>>> = LazyLock::new(Mutex::default);
static ALLOWED_WRITE: LazyLock<Mutex<HashSet<PathBuf>>> = LazyLock::new(Mutex::default);

pub fn allow_read(path: &Path) {
    if let Ok(canonical) = std::fs::canonicalize(path) {
        ALLOWED_READ
            .lock()
            .expect("never poisoned")
            .insert(canonical);
    }
}

pub fn allow_write(path: &Path) {
    if path.is_absolute() {
        ALLOWED_WRITE
            .lock()
            .expect("never poisoned")
            .insert(path.to_path_buf());
    }
}

pub fn is_read_allowed(path: &Path) -> bool {
    std::fs::canonicalize(path).is_ok_and(|canonical| {
        ALLOWED_READ
            .lock()
            .expect("never poisoned")
            .contains(&canonical)
    })
}

fn param<'a>(command: &'a CommandRequest, name: &str) -> Result<&'a str, CommandError> {
    command.params[name]
        .as_str()
        .ok_or_else(|| CommandError::new(format!("`{name}` is missing")))
}

fn inside(command: &CommandRequest) -> Result<PathBuf, CommandError> {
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
    if !path.is_absolute() || !ALLOWED_WRITE.lock().expect("never poisoned").contains(path) {
        return Err(CommandError::new("Choose a destination before exporting"));
    }
    done(disk::replace(path, body(&command)))
}

fn read_outside(command: CommandRequest) -> CommandResult {
    let path = Path::new(param(&command, "path")?);
    if !is_read_allowed(path) {
        return Err(CommandError::new("That file wasn't chosen to be opened"));
    }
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
