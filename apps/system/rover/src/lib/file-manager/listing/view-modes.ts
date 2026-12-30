import type { FileEntry, Settings, UserDirs, ViewMode } from '#lib/bindings.js';
import { mostlyMedia } from '../../../../adler/listing/gallery';
import { trimTrailingSlash } from '#lib/utils/paths.js';

const GALLERY_DIRS: (keyof UserDirs)[] = ['pictures', 'videos'];

function isGalleryDir(path: string, dirs: UserDirs | null) {
	return GALLERY_DIRS.some((key) => dirs?.[key] && trimTrailingSlash(dirs[key]) === path);
}

export function viewModeForPath(path: string, entries: FileEntry[], appSettings: Settings, dirs: UserDirs | null): ViewMode {
	const normalized = trimTrailingSlash(path);
	const saved = appSettings.folderViewModes[normalized];
	if (saved) return saved;
	return isGalleryDir(normalized, dirs) || mostlyMedia(entries, (entry) => !entry.isDir && !entry.isHidden) ? 'grid' : 'list';
}
