use std::fmt::Write;

use anyhow::{Context, Result, ensure};

use luft_meet::resize::ROOT_TYPE;

use super::Relocation;

const STATE_TYPE: &str = "ca7d7ccb-63ed-4c53-861c-1742536059cc";

fn number(record: &str, key: &str) -> Result<u64> {
    let value = record.split(',').find_map(|field| {
        let (name, value) = field.trim().split_once('=')?;
        (name == key).then_some(value.trim())
    });
    Ok(value.with_context(|| format!("Missing {key}"))?.parse()?)
}

impl Relocation {
    pub fn split_gpt(&self, dump: &str, partition: &str) -> Result<String> {
        let mut lines = dump.lines().filter_map(|line| line.split_once(':'));
        ensure!(
            lines
                .clone()
                .any(|(field, value)| field == "label" && value.trim() == "gpt"),
            "Expected a GPT"
        );
        ensure!(
            lines
                .clone()
                .any(|(field, value)| field == "unit" && value.trim() == "sectors"),
            "Unknown partition units"
        );
        let sector: u64 = lines
            .find_map(|(field, value)| (field == "sector-size").then_some(value.trim()))
            .context("Missing sector size")?
            .parse()?;
        ensure!(matches!(sector, 512 | 4096), "Unsupported sector size");
        let mut result = String::new();
        let mut state = None;
        for line in dump.lines() {
            let Some((node, entry)) = line
                .split_once(':')
                .filter(|(node, _)| node.trim() == partition)
            else {
                writeln!(result, "{line}")?;
                continue;
            };
            ensure!(state.is_none(), "Repeated partition");
            let start = number(entry, "start")?;
            let size = number(entry, "size")?;
            ensure!(
                size.checked_mul(sector) == Some(self.length + self.shift),
                "Partition size changed"
            );
            let kind = entry
                .split(',')
                .find_map(|field| field.trim().strip_prefix("type="))
                .context("Missing partition type")?;
            ensure!(
                kind.eq_ignore_ascii_case(ROOT_TYPE),
                "Unexpected system partition"
            );
            let id = entry
                .split(',')
                .find_map(|field| field.trim().strip_prefix("uuid="))
                .context("Missing system partition UUID")?;
            let system = self.shift / sector;
            let at = start
                .checked_add(system)
                .context("Partition start out of range")?;
            writeln!(
                result,
                "{node}: start={start}, size={system}, type={kind}, uuid={id}, name=\"Luft\""
            )?;
            state = Some(format!(
                "start={at}, size={}, type={STATE_TYPE}, name=\"Luft state\"",
                size - system
            ));
        }
        writeln!(result, "{}", state.context("Missing system partition")?)?;
        Ok(result)
    }
}
