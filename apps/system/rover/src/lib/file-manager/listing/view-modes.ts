import type { FileEntry, Settings, UserDirs, ViewMode } from '#lib/bindings.js';
import { fileKind } from '#lib/utils/kinds.js';
import { trimTrailingSlash } from '#lib/utils/paths.js';

const GALLERY_DIRS: (keyof UserDirs)[] = ['pictures', 'videos'];
const FEWEST_MEDIA = 3;
const MEDIA_SHARE = 2 / 3;

function mostlyMedia(entries: FileEntry[]) {
	const files = entries.filter((entry) => !entry.isDir && !entry.isHidden);
	const media = files.filter((entry) => ['image', 'video'].includes(fileKind(entry))).length;
	return media >= FEWEST_MEDIA && media >= files.length * MEDIA_SHARE;
}

function isGalleryDir(path: string, dirs: UserDirs | null) {
	return GALLERY_DIRS.some((key) => dirs?.[key] && trimTrailingSlash(dirs[key]) === path);
}

export function viewModeForPath(path: string, entries: FileEntry[], appSettings: Settings, dirs: UserDirs | null): ViewMode {
	const normalized = trimTrailingSlash(path);
	const saved = appSettings.folderViewModes[normalized];
	if (saved) return saved;
	return isGalleryDir(normalized, dirs) || mostlyMedia(entries) ? 'grid' : 'list';
}
