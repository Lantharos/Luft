import type { FileEntry } from '#lib/bindings.js';
import { DOCUMENT_ART } from '#lib/components/pane/kind-icons.js';
import { folderLooks } from '#lib/features/looks/looks.svelte.js';
import { thumbnails } from '#lib/features/onscreen/thumbnails.svelte.js';
import { googleDocument, isAppBundle, mayBeTransparent } from '#lib/utils/kinds.js';

export function entryArt(entry: FileEntry) {
	if (entry.isDir) return { ...folderLooks.of(entry), locked: entry.locked };
	const document = googleDocument(entry);
	if (document) return DOCUMENT_ART[document];
	return { thumbnail: thumbnails.source(entry), backdrop: mayBeTransparent(entry), app: isAppBundle(entry), locked: entry.locked };
}
