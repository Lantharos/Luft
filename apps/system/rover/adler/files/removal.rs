use std::path::PathBuf;

use gio::prelude::*;
use gio::{Cancellable, File, FileType, IOErrorEnum};
use rover_lib::transfers::{Change, OperationType};

use super::{Failure, Job, LINK, Result, check_folder, parent};

/// Moves something that is being replaced out of the way.
pub(super) fn put(file: &File, cancel: &Cancellable) -> Result<Option<rover_lib::Trashed>> {
    let Some(path) = file.path().filter(|_| file.is_native()) else {
        file.trash(Some(cancel))?;
        return Ok(None);
    };
    cancel.set_error_if_cancelled()?;
    rover_lib::trash_item(&path)
        .map(Some)
        .map_err(Failure::Transfer)
}

/// Whether something goes to a trash when it is deleted. Cloud drives and most servers have none.
pub(in crate::apps::rover::backend) fn has_trash(file: &File) -> bool {
    if file.is_native() {
        return file
            .path()
            .is_some_and(|path| !rover_lib::is_cloud(&path.to_string_lossy()));
    }
    file.query_info("access::can-trash", LINK, Cancellable::NONE)
        .is_ok_and(|info| info.boolean("access::can-trash"))
}

fn paths(files: &[File]) -> Option<Vec<String>> {
    files
        .iter()
        .map(|file| {
            let path = file.path().filter(|_| file.is_native())?;
            path.into_os_string().into_string().ok()
        })
        .collect()
}

/// The files behind items of the trash.
fn trashed(uris: &[String]) -> Result<Vec<String>> {
    uris.iter()
        .map(|uri| {
            let file = File::for_uri(uri);
            if !file.has_parent(Some(&File::for_uri("trash:///"))) {
                return Err(Failure::Message("rover-files-invalid-source"));
            }
            file.query_info("standard::target-uri", LINK, Cancellable::NONE)?
                .attribute_string("standard::target-uri")
                .and_then(|target| File::for_uri(&target).path())
                .map(PathBuf::into_os_string)
                .and_then(|path| path.into_string().ok())
                .ok_or(Failure::Message("rover-files-invalid-source"))
        })
        .collect()
}

impl Job {
    fn removable(&self, uris: &[String]) -> Result<Vec<File>> {
        uris.iter()
            .map(|uri| {
                let file = File::for_uri(uri);
                if file.has_uri_scheme("trash") {
                    return Err(Failure::Message("rover-files-invalid-source"));
                }
                check_folder(&parent(&file)?)?;
                Ok(file)
            })
            .collect()
    }

    fn engine(&self) -> &rover_lib::transfers::Transfer {
        self.engine.as_ref().expect("this job started with one")
    }

    pub(super) fn trash(&mut self, uris: &[String]) -> Result<()> {
        let files = self.removable(uris)?;
        if !files.iter().all(has_trash) {
            return Err(Failure::Trashless);
        }
        if let Some(paths) = paths(&files) {
            let mut change = Change::default();
            let result = self.engine().trash(paths, &mut change);
            self.record.transferred(change);
            return result.map_err(Failure::Transfer);
        }
        self.begin(OperationType::Trash, files.len());
        for (index, file) in files.iter().enumerate() {
            self.index = index;
            self.progress(file, 0, 0);
            self.check()?;
            self.record.trashed(put(file, &self.cancel)?);
        }
        Ok(())
    }

    pub(super) fn delete(&mut self, uris: &[String]) -> Result<()> {
        let files = self.removable(uris)?;
        if let Some(paths) = paths(&files) {
            return self.engine().delete(paths).map_err(Failure::Transfer);
        }
        self.begin(OperationType::Delete, files.len());
        for (index, file) in files.iter().enumerate() {
            self.index = index;
            self.erase(file)?;
        }
        Ok(())
    }

    /// Deletes a file on a server, and first what is inside it when it is a folder.
    fn erase(&mut self, file: &File) -> Result<()> {
        self.check()?;
        self.progress(file, 0, 0);
        match file.delete(Some(&self.cancel)) {
            Err(error) if error.matches(IOErrorEnum::NotEmpty) => {}
            Err(error)
                if error.matches(IOErrorEnum::Failed)
                    && file.query_file_type(LINK, Some(&self.cancel)) == FileType::Directory => {}
            result => return Ok(result?),
        }
        let children = file.enumerate_children("standard::name", LINK, Some(&self.cancel))?;
        while let Some(info) = children.next_file(Some(&self.cancel))? {
            self.erase(&file.child(info.name()))?;
        }
        Ok(file.delete(Some(&self.cancel))?)
    }

    pub(super) fn restore(&mut self, uris: &[String]) -> Result<Vec<String>> {
        let items = trashed(uris)?;
        let mut change = Change::default();
        let result = self.engine().restore(items, &mut change);
        self.record.transferred(change);
        let restored = result.map_err(Failure::Transfer)?;
        Ok(restored
            .into_iter()
            .map(|path| File::for_path(path).uri().into())
            .collect())
    }

    pub(super) fn empty(&mut self, uris: &[String]) -> Result<()> {
        self.engine()
            .empty(trashed(uris)?)
            .map_err(Failure::Transfer)
    }
}
