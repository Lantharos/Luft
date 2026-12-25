//! An uncaught error or unhandled promise rejection of one of Luft's
//! interfaces, as V8 describes it: its message, then a line for each frame.

const FRAME: &str = "at ";

#[derive(Debug, PartialEq)]
pub struct ScriptError {
    pub message: String,
    pub frames: Vec<String>,
}

fn frame(line: &str) -> Option<String> {
    let described = line.trim_start().strip_prefix(FRAME)?;
    Some(match described.rsplit_once(" (") {
        Some((function, place)) => format!("{function}@{}", place.trim_end_matches(')')),
        None => format!("@{described}"),
    })
}

impl ScriptError {
    pub fn parse(error: &str) -> Self {
        let lines: Vec<&str> = error.lines().collect();
        let stack = lines
            .iter()
            .rposition(|line| frame(line).is_none())
            .map_or(0, |last| last + 1);
        let (message, frames) = lines.split_at(stack);
        Self {
            message: message.join("\n"),
            frames: frames.iter().filter_map(|line| frame(line)).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ScriptError;

    #[test]
    fn tells_the_message_from_the_stack() {
        let error = "TypeError: Cannot read properties of null (reading 'name')\n    \
                     at title (<anonymous>:1:88)\n    at <anonymous>:3:12\n    \
                     at new Panel (<anonymous>:3:40)";
        assert_eq!(
            ScriptError::parse(error),
            ScriptError {
                message: "TypeError: Cannot read properties of null (reading 'name')".into(),
                frames: vec![
                    "title@<anonymous>:1:88".into(),
                    "@<anonymous>:3:12".into(),
                    "new Panel@<anonymous>:3:40".into(),
                ],
            }
        );
    }
}
