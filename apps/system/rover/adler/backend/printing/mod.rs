mod pdf;
mod render;

use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

use luft_app::portal::print as portal;
use luft_i18n::t;

use super::apps::local;
use crate::apps::rover::L10N;

enum Source {
    Pdf(PathBuf),
    Image(PathBuf),
    Text(PathBuf),
}

fn failed(error: impl std::fmt::Display) -> String {
    eprintln!("rover: {error}");
    t!(L10N, "rover-print-prepare-error")
}

fn name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

fn unreadable(path: &Path) -> String {
    t!(L10N, "rover-print-read-error", name = name(path))
}

impl Source {
    fn path(&self) -> &Path {
        match self {
            Self::Pdf(path) | Self::Image(path) | Self::Text(path) => path,
        }
    }

    fn read(uri: String) -> Result<Self, String> {
        let path =
            PathBuf::from(local(&uri).ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?);
        if !path.is_file() || rover_lib::vaults::is_locked(&path, false) {
            return Err(unreadable(&path));
        }
        let mut head = Vec::new();
        File::open(&path)
            .and_then(|file| file.take(8192).read_to_end(&mut head))
            .map_err(|_| unreadable(&path))?;
        if head.windows(5).take(1024).any(|bytes| bytes == b"%PDF-") {
            Ok(Self::Pdf(path))
        } else if gio::content_type_guess(Some(&path), head.as_slice())
            .0
            .starts_with("image/")
        {
            Ok(Self::Image(path))
        } else if !head.contains(&0) {
            Ok(Self::Text(path))
        } else {
            Err(unreadable(&path))
        }
    }

    fn is_pdf(&self) -> bool {
        matches!(self, Self::Pdf(_))
    }
}

/// Prints files as one document, after asking how unless all of them are laid out already.
pub async fn print(parent: &str, uris: Vec<String>) -> Result<(), String> {
    let sources = adler::blocking(move || {
        uris.into_iter()
            .map(Source::read)
            .collect::<Result<Vec<_>, _>>()
    })
    .await?;
    let first = sources
        .first()
        .ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?;
    let title = name(first.path());
    let layout = if sources.iter().all(Source::is_pdf) {
        None
    } else {
        match portal::prepare(parent, &title).await {
            Ok(Some(layout)) => Some(layout),
            Ok(None) => return Ok(()),
            Err(error) => {
                eprintln!("rover: {error}");
                return Err(t!(L10N, "rover-print-portal-error"));
            }
        }
    };
    let token = layout.as_ref().map(|l| l.token);
    let file = adler::blocking(move || pdf::assemble(&sources, layout.as_ref())).await?;
    portal::document(parent, &title, &file, token)
        .await
        .map_err(|error| {
            eprintln!("rover: {error}");
            t!(L10N, "rover-print-submit-error")
        })?;
    Ok(())
}
