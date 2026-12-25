use std::process::{Command, Stdio};

use anyhow::{Context, Result, anyhow};

/// The last line a program wrote to its error output, as why it failed.
pub fn failure(program: &str, stderr: &[u8]) -> anyhow::Error {
    let text = String::from_utf8_lossy(stderr);
    let message = text
        .lines()
        .rev()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(|line| {
            line.strip_prefix("error:")
                .or_else(|| line.strip_prefix("Error:"))
                .unwrap_or(line)
                .trim()
                .to_owned()
        })
        .unwrap_or_else(|| format!("{program} stopped unexpectedly."));
    anyhow!(message)
}

/// Runs `command` and returns what it wrote, or why it failed.
pub fn run(command: &mut Command) -> Result<Vec<u8>> {
    let output = command
        .stdin(Stdio::null())
        .output()
        .with_context(|| format!("Starting {command:?}"))?;
    if !output.status.success() {
        return Err(failure(
            &command.get_program().to_string_lossy(),
            &output.stderr,
        ));
    }
    Ok(output.stdout)
}

pub fn text(command: &mut Command) -> Result<String> {
    Ok(String::from_utf8_lossy(&run(command)?).into_owned())
}

/// The outcome of steps that were all tried, whether or not one before failed: the first
/// failure, with the others in the journal.
pub fn all(results: impl IntoIterator<Item = Result<()>>) -> Result<()> {
    let mut failures = results.into_iter().filter_map(Result::err);
    let Some(first) = failures.next() else {
        return Ok(());
    };
    for failure in failures {
        eprintln!("{failure:#}");
    }
    Err(first)
}
