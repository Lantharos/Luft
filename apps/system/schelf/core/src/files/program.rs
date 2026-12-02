use std::path::Path;

use luft_policy::Policy;
use luft_software::apps::program;

use super::OpenedFile;

pub(super) fn program(path: &str) -> Option<OpenedFile> {
    let file = Path::new(path);
    let program = program::inspect(file)?;
    Some(OpenedFile::Program {
        path: path.to_owned(),
        name: file.file_name()?.to_string_lossy().into_owned(),
        size: file.metadata().map(|metadata| metadata.len()).unwrap_or(0),
        origin: program::origin(file),
        graphical: program.graphical,
        runs_here: program.runs_here,
        blocked: !Policy::load().apps.downloaded,
    })
}
