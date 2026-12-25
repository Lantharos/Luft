use std::fs;
use std::path::Path;

use tempfile::TempDir;

use super::{Board, archive, failed, frames, new_id, pcm_file};
use crate::audio::{decode, pcm};

/// A board from a file with its sounds decoded, which goes again unless it's
/// added to the library.
pub struct Unpacked {
    folder: TempDir,
    pub(super) board: Board,
}

impl Unpacked {
    /// Unpacks the board at `path` beside the library in `data`.
    pub fn read(data: &Path, path: &Path) -> Result<Self, String> {
        let folder = tempfile::Builder::new()
            .prefix("importing-")
            .tempdir_in(data)
            .map_err(failed)?;
        let mut board = archive::read(path, folder.path())?;
        board.id = new_id();
        for sound in &mut board.sounds {
            let samples = decode::decode(&folder.path().join(&sound.file))?;
            sound.fit(frames(&samples)?);
            pcm::write(&folder.path().join(pcm_file(sound.id)), &samples).map_err(failed)?;
        }
        Ok(Self { folder, board })
    }

    pub(super) fn move_files(&self, to: &Path) -> Result<(), String> {
        for file in fs::read_dir(self.folder.path()).map_err(failed)? {
            let file = file.map_err(failed)?;
            fs::rename(file.path(), to.join(file.file_name())).map_err(failed)?;
        }
        Ok(())
    }
}
