use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;

use super::{
    COPY, Failure, Job, LINK, Result, check_folder, identity, local, publish, removal, seen, stage,
};
use gio::{File, FileInfo, FileType, IOErrorEnum, prelude::*};
use rover_lib::transfers::{Change, Conflict, ConflictItem, OperationType, Resolution};

const META: &str = "standard::name,standard::type,standard::display-name,standard::size,time::modified,etag::value,id::file";

fn path(file: &File) -> Option<String> {
    if !file.is_native() {
        return None;
    }
    file.path()?.into_os_string().into_string().ok()
}

fn size(info: &FileInfo) -> u64 {
    if info.file_type() == FileType::Directory || !info.has_attribute("standard::size") {
        0
    } else {
        info.size().max(0) as u64
    }
}

fn description(file: &File, info: &FileInfo) -> ConflictItem {
    let name = String::from(info.display_name());
    let is_dir = info.file_type() == FileType::Directory;
    ConflictItem {
        mime_type: (!is_dir)
            .then(|| rover_lib::named_mime_type(&name))
            .flatten(),
        name,
        path: file.parse_name().into(),
        is_dir,
        size: size(info),
        modified: info.modification_date_time().map(|time| time.to_unix()),
    }
}

#[derive(Default)]
struct Rules {
    files: Option<Resolution>,
    folders: Option<Resolution>,
}

impl Rules {
    fn ask(
        &mut self,
        job: &Job,
        source: &File,
        from: &FileInfo,
        target: &File,
        to: &FileInfo,
    ) -> Result<Resolution> {
        let folders =
            from.file_type() == FileType::Directory && to.file_type() == FileType::Directory;
        if let Some(policy) = if folders { self.folders } else { self.files } {
            return Ok(policy);
        }
        let conflict = Conflict {
            source: description(source, from),
            target: description(target, to),
        };
        let (resolution, all) = job
            .activity
            .as_ref()
            .unwrap()
            .ask(conflict)
            .map_err(Failure::Transfer)?;
        if all {
            match resolution {
                Resolution::Merge => self.folders = Some(resolution),
                Resolution::Replace => self.files = Some(resolution),
                Resolution::Skip | Resolution::KeepBoth => {
                    self.files = Some(resolution);
                    self.folders = Some(resolution);
                }
            }
        }
        Ok(resolution)
    }
}

impl Job {
    pub(super) fn transfer(
        &mut self,
        uris: Vec<String>,
        dest: &File,
        cut: bool,
    ) -> Result<Vec<String>> {
        check_folder(dest)?;
        let files: Vec<_> = uris.iter().map(|uri| File::for_uri(uri)).collect();
        let mut checked = HashSet::new();
        for file in &files {
            if let Some(parent) = file.parent()
                && checked.insert(parent.uri())
            {
                check_folder(&parent)?;
            }
        }
        if let Some(directory) = path(dest)
            && let Some(paths) = files.iter().map(path).collect::<Option<Vec<_>>>()
        {
            self.check()?;
            let mut change = Change::default();
            let result = self
                .engine
                .as_ref()
                .unwrap()
                .run(paths, directory, cut, &mut change);
            self.record.transferred(change);
            return result
                .map(|paths| {
                    paths
                        .into_iter()
                        .map(|path| File::for_path(path).uri().into())
                        .collect()
                })
                .map_err(Failure::Transfer);
        }
        let mut selected = Vec::new();
        self.begin(
            if cut {
                OperationType::Move
            } else {
                OperationType::Copy
            },
            files.len(),
        );
        let mut rules = Rules::default();
        for (index, original) in files.into_iter().enumerate() {
            self.index = index;
            self.check()?;
            let info = original.query_info(META, LINK, Some(&self.cancel))?;
            self.grouped = info.file_type() == FileType::Directory;
            if let Some(result) = self.gio_transfer(&original, &info, dest, cut, &mut rules)? {
                selected.push(result.uri().into());
            }
        }
        Ok(selected)
    }

    fn copying(&mut self, source: &File, done: i64, total: i64) {
        if self.check().is_err() {
            self.cancel.cancel();
            return;
        }
        if self.grouped {
            self.progress(source, 0, 0);
        } else {
            self.progress(source, done, total);
        }
    }

    fn copy(
        &mut self,
        source: &File,
        target: &File,
        directory: bool,
        seen: &mut Option<seen::Seen>,
    ) -> Result<()> {
        self.check()?;
        let cancel = self.cancel.clone();
        if let Some(seen) = seen {
            let original = local(source)?;
            seen.add(&original, &fs::symlink_metadata(&original)?);
        }
        if !directory {
            source.copy(
                target,
                COPY,
                Some(&cancel),
                Some(&mut |done, total| self.copying(source, done, total)),
            )?;
            return Ok(());
        }
        let children =
            source.enumerate_children("standard::name,standard::type", LINK, Some(&cancel))?;
        target.make_directory(Some(&cancel))?;
        while let Some(info) = children.next_file(Some(&cancel))? {
            let file = source.child(info.name());
            self.copy(
                &file,
                &target.child(info.name()),
                info.file_type() == FileType::Directory,
                seen,
            )?;
        }
        if let Some((from, to)) = source.path().zip(target.path()) {
            std::fs::set_permissions(to, std::fs::metadata(from)?.permissions())?;
        }
        Ok(())
    }

    fn gio_transfer(
        &mut self,
        source: &File,
        info: &FileInfo,
        folder: &File,
        cut: bool,
        rules: &mut Rules,
    ) -> Result<Option<File>> {
        self.check()?;
        let basename = source
            .basename()
            .ok_or(Failure::Message("rover-files-invalid-source"))?;
        let directory = info.file_type() == FileType::Directory;
        if directory {
            let inside = source.is_native()
                && folder.is_native()
                && source.path().zip(folder.path()).is_some_and(|(from, to)| {
                    identity::of_folder(&from).is_some_and(|id| identity::around(&to).contains(&id))
                });
            if inside || folder.equal(source) || folder.has_prefix(source) {
                return Err(Failure::Message("rover-operations-inside-itself"));
            }
        }
        if cut && source.has_parent(Some(folder)) {
            return Err(Failure::Message("rover-operations-already-here"));
        }
        let mut target = folder.child(&basename);
        let mut replace = None;
        if target.equal(source) {
            target = self.available(folder, &basename, directory)?;
        } else {
            match target.query_info(META, LINK, Some(&self.cancel)) {
                Err(e) if e.matches(IOErrorEnum::NotFound) => {}
                Err(e) => return Err(e.into()),
                Ok(existing) => match rules.ask(self, source, info, &target, &existing)? {
                    Resolution::Skip => return Ok(None),
                    Resolution::KeepBoth => {
                        target = self.available(folder, &basename, directory)?
                    }
                    Resolution::Merge => {
                        if !directory || existing.file_type() != FileType::Directory {
                            return Err(Failure::Message("rover-files-invalid-source"));
                        }
                        self.verify(&target, &existing)?;
                        self.merge(source, &target, cut, rules)?;
                        return Ok(Some(target));
                    }
                    Resolution::Replace => {
                        if source.has_prefix(&target)
                            || (directory && existing.file_type() == FileType::Directory)
                        {
                            return Err(Failure::Message("rover-files-invalid-source"));
                        }
                        replace = Some(existing);
                    }
                },
            }
        }
        self.check()?;
        self.place(source, &target, cut, directory, replace.as_ref(), rules)?;
        if cut {
            self.record.moved(&target, source)
        } else {
            self.record.created(&target)
        }
        Ok(Some(target))
    }

    fn merge(&mut self, source: &File, target: &File, cut: bool, rules: &mut Rules) -> Result<()> {
        check_folder(source)?;
        check_folder(target)?;
        let listing = source.enumerate_children(META, LINK, Some(&self.cancel))?;
        let mut children = Vec::new();
        while let Some(info) = listing.next_file(Some(&self.cancel))? {
            self.check()?;
            children.push(info);
        }
        drop(listing);
        for info in children {
            self.gio_transfer(&source.child(info.name()), &info, target, cut, rules)?;
        }
        if cut {
            self.check()?;
            match source.delete(Some(&self.cancel)) {
                Err(e) if e.matches(IOErrorEnum::NotEmpty) => {}
                result => result?,
            }
        }
        Ok(())
    }

    fn verify(&self, target: &File, previous: &FileInfo) -> Result<()> {
        let current = target.query_info(META, LINK, Some(&self.cancel))?;
        if current.etag() != previous.etag()
            || current.attribute_string("id::file") != previous.attribute_string("id::file")
            || current.file_type() != previous.file_type()
            || size(&current) != size(previous)
            || current.modification_date_time() != previous.modification_date_time()
        {
            return Err(Failure::Message("rover-history-changed"));
        }
        Ok(())
    }

    fn displace(&mut self, target: &File, replace: Option<&FileInfo>) -> Result<()> {
        self.check()?;
        let Some(previous) = replace else {
            return Ok(());
        };
        self.verify(target, previous)?;
        let trashed = removal::put(target, &self.cancel)?;
        self.record.trashed(trashed);
        Ok(())
    }

    fn place(
        &mut self,
        source: &File,
        target: &File,
        cut: bool,
        directory: bool,
        replace: Option<&FileInfo>,
        rules: &mut Rules,
    ) -> Result<()> {
        let cancel = self.cancel.clone();
        if target.is_native() {
            let to = local(target)?
                .parent()
                .ok_or(Failure::Message("rover-files-invalid-source"))?
                .to_owned();
            let from = if source.is_native() {
                source.path()
            } else {
                None
            };
            if cut
                && let Some(original) = &from
                && fs::symlink_metadata(original)?.dev() == fs::metadata(&to)?.dev()
            {
                self.displace(target, replace)?;
                return publish(original, target);
            }
            if !cut || from.is_some() {
                let scratch = stage(&to)?;
                let staged = scratch.path().join("data");
                let mut seen = cut.then(seen::Seen::default);
                self.copy(source, &File::for_path(&staged), directory, &mut seen)?;
                self.displace(target, replace)?;
                publish(&staged, target)?;
                if let (Some(seen), Some(original)) = (seen, from) {
                    if !seen.is_all_of(&original) {
                        return Err(Failure::Message("rover-original-changed"));
                    }
                    removal::put(source, &self.cancel)?;
                }
                return Ok(());
            }
        }
        self.displace(target, replace)?;
        if cut {
            match source.move_(
                target,
                COPY,
                Some(&cancel),
                Some(&mut |done, total| self.copying(source, done, total)),
            ) {
                Err(error)
                    if directory
                        && (error.matches(IOErrorEnum::WouldRecurse)
                            || error.matches(IOErrorEnum::NotSupported)) =>
                {
                    target.make_directory(Some(&cancel))?;
                    self.merge(source, target, true, rules)?;
                }
                result => result?,
            }
        } else {
            self.copy(source, target, directory, &mut None)?;
        }
        Ok(())
    }
}
