mod archive;
mod model;
mod peaks;
#[cfg(test)]
mod tests;
mod unpacked;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::{fs, io};

pub use model::{Board, BoardId, Library, Look, Sound, Trigger};
pub use peaks::peaks;
pub use unpacked::Unpacked;

use luft_i18n::t;

use crate::L10N;
use crate::audio::pcm::{self, Pcm};
use crate::audio::{CHANNELS, SoundId, decode};

const LIBRARY_FILE: &str = "library.json";
const SOUNDS_FOLDER: &str = "sounds";
const DEFAULT_COLOR: &str = "sand";
const FULL_LEVEL: f32 = 1.0;

pub fn sound_gone() -> String {
    t!(L10N, "error-sound-gone")
}

fn board_gone() -> String {
    t!(L10N, "error-board-gone")
}

fn failed(error: impl ToString) -> String {
    error.to_string()
}

fn frames(samples: &[f32]) -> Result<u32, String> {
    u32::try_from(samples.len() / CHANNELS).map_err(|_| t!(L10N, "error-too-long"))
}

fn new_id() -> u32 {
    let mut bytes = [0; 4];
    getrandom::fill(&mut bytes).expect("the system gives random numbers");
    u32::from_ne_bytes(bytes) >> 1
}

pub struct Store {
    folder: PathBuf,
    pub library: Library,
    /// Where the saved library was put when it couldn't be read.
    pub unread: Option<PathBuf>,
    decoded: HashMap<SoundId, Arc<Pcm>>,
}

impl Store {
    pub fn open(folder: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(folder.join(SOUNDS_FOLDER)).map_err(failed)?;
        let saved = folder.join(LIBRARY_FILE);
        let library = match fs::read(&saved) {
            Ok(bytes) => serde_json::from_slice(&bytes).ok(),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Some(Library::default()),
            Err(_) => None,
        };
        let unread = match library {
            Some(_) => None,
            None => {
                let aside = folder.join(format!("library-unread-{}.json", new_id()));
                fs::rename(&saved, &aside).map_err(failed)?;
                Some(aside)
            }
        };
        let mut store = Self {
            folder,
            library: library.unwrap_or_default(),
            unread,
            decoded: HashMap::new(),
        };
        if store.library.boards.is_empty() {
            store.add_board(t!(L10N, "first-board"))?;
        }
        store.open_decoded()?;
        Ok(store)
    }

    fn open_decoded(&mut self) -> Result<(), String> {
        let before: Vec<Sound> = self.library.sounds().cloned().collect();
        for sound in &before {
            match self.stored_pcm(sound.id) {
                Some((pcm, frames)) if frames == sound.frames => self.keep(sound.id, pcm, frames),
                _ => {
                    let _ = self.decode_again(sound.id);
                }
            }
        }
        if self.library.sounds().eq(&before) {
            return Ok(());
        }
        self.save()
    }

    /// A sound as it was decoded before, and how many frames that has.
    fn stored_pcm(&self, id: SoundId) -> Option<(Pcm, u32)> {
        let pcm = Pcm::open(&self.pcm_path(id)).ok()?;
        let frames = frames(pcm.samples()).ok()?;
        Some((pcm, frames))
    }

    /// Makes a sound playable.
    fn keep(&mut self, id: SoundId, pcm: Pcm, frames: u32) {
        if let Some(sound) = self.library.sound_mut(id) {
            sound.fit(frames);
            self.decoded.insert(id, Arc::new(pcm));
        }
    }

    fn open_pcm(&mut self, id: SoundId) -> Result<(), String> {
        let (pcm, frames) = self
            .stored_pcm(id)
            .ok_or_else(|| t!(L10N, "error-unreadable"))?;
        self.keep(id, pcm, frames);
        Ok(())
    }

    fn decode_again(&mut self, id: SoundId) -> Result<(), String> {
        let sound = self.library.sound(id).ok_or_else(sound_gone)?;
        let samples = decode::decode(&self.file_path(&sound.file))?;
        pcm::write(&self.pcm_path(id), &samples).map_err(failed)?;
        self.open_pcm(id)
    }

    fn pcm_path(&self, id: SoundId) -> PathBuf {
        self.file_path(&pcm_file(id))
    }

    pub fn file_path(&self, file: &str) -> PathBuf {
        self.sounds_folder().join(file)
    }

    pub fn save(&self) -> Result<(), String> {
        let bytes = serde_json::to_vec(&self.library).map_err(failed)?;
        luft_app::files::replace(&self.folder.join(LIBRARY_FILE), &bytes).map_err(failed)
    }

    pub fn pcm(&self, id: SoundId) -> Option<Arc<Pcm>> {
        self.decoded.get(&id).cloned()
    }

    pub fn add_board(&mut self, name: String) -> Result<BoardId, String> {
        let id = new_id();
        self.library.boards.push(Board {
            id,
            name,
            sounds: Vec::new(),
        });
        self.save()?;
        Ok(id)
    }

    pub fn rename_board(&mut self, id: BoardId, name: String) -> Result<(), String> {
        self.library.board_mut(id).ok_or_else(board_gone)?.name = name;
        self.save()
    }

    pub fn remove_board(&mut self, id: BoardId) -> Result<(), String> {
        let index = self
            .library
            .boards
            .iter()
            .position(|board| board.id == id)
            .ok_or_else(board_gone)?;
        let board = self.library.boards.remove(index);
        for sound in &board.sounds {
            self.forget_files(sound);
        }
        if self.library.boards.is_empty() {
            self.add_board(t!(L10N, "first-board"))?;
        }
        self.save()
    }

    pub fn add_prepared(&mut self, board: BoardId, prepared: Prepared) -> Result<Sound, String> {
        let sound = prepared.sound.clone();
        self.decoded.insert(sound.id, prepared.pcm);
        self.library
            .board_mut(board)
            .ok_or_else(board_gone)?
            .sounds
            .push(prepared.sound);
        self.save()?;
        Ok(sound)
    }

    pub fn update(&mut self, sound: Sound) -> Result<(), String> {
        let current = self.library.sound_mut(sound.id).ok_or_else(sound_gone)?;
        let frames = current.frames;
        let before = current.look.clone();
        *current = Sound {
            file: current.file.clone(),
            ..sound
        };
        current.fit(frames);
        self.save()?;
        self.forget_picture(&before);
        Ok(())
    }

    pub fn remove(&mut self, id: SoundId) -> Result<(), String> {
        let sound = self.library.sound(id).cloned().ok_or_else(sound_gone)?;
        for board in &mut self.library.boards {
            board.sounds.retain(|sound| sound.id != id);
        }
        self.forget_files(&sound);
        self.save()
    }

    pub fn reorder(&mut self, board: BoardId, order: &[SoundId]) -> Result<(), String> {
        let board = self.library.board_mut(board).ok_or_else(board_gone)?;
        board.sounds.sort_by_key(|sound| {
            order
                .iter()
                .position(|id| *id == sound.id)
                .unwrap_or(usize::MAX)
        });
        self.save()
    }

    pub fn set_picture(&mut self, id: SoundId, picture: &Path) -> Result<(), String> {
        let extension = picture
            .extension()
            .and_then(|extension| extension.to_str())
            .unwrap_or("png");
        let file = format!("{}-picture.{extension}", new_id());
        fs::copy(picture, self.file_path(&file)).map_err(failed)?;
        let sound = self.library.sound_mut(id).ok_or_else(sound_gone)?;
        let before = std::mem::replace(&mut sound.look, Look::Picture(file));
        self.save()?;
        self.forget_picture(&before);
        Ok(())
    }

    /// Deletes the file of a picture that no sound shows any more.
    fn forget_picture(&self, look: &Look) {
        if let Look::Picture(file) = look
            && !self.library.sounds().any(|sound| sound.look == *look)
        {
            let _ = fs::remove_file(self.file_path(file));
        }
    }

    fn forget_files(&mut self, sound: &Sound) {
        self.decoded.remove(&sound.id);
        let _ = fs::remove_file(self.pcm_path(sound.id));
        let _ = fs::remove_file(self.file_path(&sound.file));
        if let Look::Picture(picture) = &sound.look {
            let _ = fs::remove_file(self.file_path(picture));
        }
    }

    pub fn folder(&self) -> &Path {
        &self.folder
    }

    pub fn sounds_folder(&self) -> PathBuf {
        self.folder.join(SOUNDS_FOLDER)
    }

    pub fn export(&self, id: BoardId, path: &Path) -> Result<(), String> {
        let board = self
            .library
            .boards
            .iter()
            .find(|board| board.id == id)
            .ok_or_else(board_gone)?;
        archive::write(board, &self.sounds_folder(), path)
    }

    pub fn add_unpacked(&mut self, unpacked: Unpacked) -> Result<BoardId, String> {
        unpacked.move_files(&self.sounds_folder())?;
        let board = unpacked.board;
        let id = board.id;
        let sounds: Vec<SoundId> = board.sounds.iter().map(|sound| sound.id).collect();
        self.library.boards.push(board);
        self.save()?;
        for sound in sounds {
            self.open_pcm(sound)?;
        }
        Ok(id)
    }
}

fn pcm_file(id: SoundId) -> String {
    format!("{id}.pcm")
}

pub struct Prepared {
    sound: Sound,
    pcm: Arc<Pcm>,
}

pub fn prepare(folder: &Path, path: &Path) -> Result<Prepared, String> {
    let samples = decode::decode(path)?;
    let frames = frames(&samples)?;
    let id = new_id();
    let extension = path
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("audio");
    let file = format!("{id}.{extension}");
    fs::copy(path, folder.join(&file)).map_err(failed)?;
    let decoded = folder.join(pcm_file(id));
    pcm::write(&decoded, &samples).map_err(failed)?;
    let name = path
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(Prepared {
        sound: Sound {
            id,
            name,
            file,
            frames,
            look: Look::Plain,
            color: DEFAULT_COLOR.into(),
            level: FULL_LEVEL,
            trim_start: 0,
            trim_end: frames,
            looping: false,
            stop_others: false,
            trigger: Trigger::Press,
        },
        pcm: Arc::new(Pcm::open(&decoded).map_err(failed)?),
    })
}
