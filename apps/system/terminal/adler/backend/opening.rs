use adler::{Event, Launch, Topic};

/// What the window was opened with.
pub static FIRST_OPENING: Topic<Opening> = Topic::new("first-opening").from_setup();

/// Terminal was started again while it runs.
pub static OPENED: Event<Opening> = Event::new("opened");

const DIRECTORY_FLAG: &str = "--working-directory";
const COMMAND_FLAGS: [&str; 3] = ["-e", "-x", "--"];

/// What to start a terminal with, which is a shell in the home folder when it says nothing else.
#[adler::data]
#[derive(Default)]
pub struct Opening {
    pub directory: Option<String>,
    pub command: Option<Vec<String>>,
}

impl Opening {
    pub fn of(launch: &Launch) -> Self {
        let mut opening = Self::default();
        let mut remaining = launch.arguments.iter();
        while let Some(argument) = remaining.next() {
            if COMMAND_FLAGS.contains(&argument.as_str()) {
                let command: Vec<String> = remaining.cloned().collect();
                opening.command = (!command.is_empty()).then_some(command);
                break;
            }
            let directory = match argument.strip_prefix(DIRECTORY_FLAG) {
                Some("") => remaining.next().map(String::as_str),
                Some(value) => value.strip_prefix('='),
                None => None,
            };
            if let Some(directory) = directory {
                let path = launch.folder.join(directory);
                opening.directory = Some(path.to_string_lossy().into_owned());
            }
        }
        opening
    }
}
