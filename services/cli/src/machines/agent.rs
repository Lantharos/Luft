//! The name of the agent luft runs for, as Terrarium shows it beside the
//! machines that agent makes.

use crate::changes::requester;

const KNOWN: [(&str, &str); 14] = [
    ("claude", "Claude Code"),
    ("claude-code", "Claude Code"),
    ("codex", "Codex"),
    ("codex-mcp-client", "Codex"),
    ("gemini", "Gemini CLI"),
    ("gemini-cli-mcp-client", "Gemini CLI"),
    ("cursor-agent", "Cursor"),
    ("opencode", "OpenCode"),
    ("aider", "Aider"),
    ("goose", "Goose"),
    ("amp", "Amp"),
    ("copilot", "GitHub Copilot"),
    ("crush", "Crush"),
    ("qwen", "Qwen Code"),
];
const INTERPRETERS: [&str; 5] = ["node", "bun", "deno", "python3", "python"];
const SPAWNERS: [&str; 2] = ["flatpak-session-helper", "flatpak-portal"];

/// The script an interpreter runs, such as `codex` for `node …/bin/codex`.
fn script_of(pid: u32) -> Option<String> {
    let line = std::fs::read(format!("/proc/{pid}/cmdline")).ok()?;
    let script = line
        .split(|byte| *byte == 0)
        .skip(1)
        .find(|argument| !argument.starts_with(b"-"))?;
    let script = std::path::Path::new(std::str::from_utf8(script).ok()?);
    Some(script.file_stem()?.to_string_lossy().into_owned())
}

/// What a program is called, by the name agents go by.
pub fn known(program: &str) -> String {
    KNOWN
        .iter()
        .find(|(name, _)| program.eq_ignore_ascii_case(name))
        .map_or_else(|| program.to_owned(), |(_, shown)| (*shown).to_owned())
}

pub fn name() -> Option<String> {
    let (pid, program) = requester::program()?;
    if SPAWNERS.contains(&program.as_str()) {
        return None;
    }
    if INTERPRETERS.contains(&program.as_str()) {
        return script_of(pid).map(|script| known(&script));
    }
    Some(known(&program))
}
