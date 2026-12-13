import { t } from '@luft/i18n';
import type { DocumentKind, FileEntry } from '#lib/bindings.js';


export type FileKind = 'folder' | 'file' | 'image' | 'video' | 'audio' | 'archive' | 'document' | 'package' | 'code';
export type PreviewKind = 'folder' | 'image' | 'video' | 'audio' | 'markdown' | 'text' | 'pdf' | 'none';

type KindSource = Pick<FileEntry, 'isDir' | 'mimeType'>;
type ContentSource = KindSource & Pick<FileEntry, 'locked'>;
type LabelSource = KindSource & Pick<FileEntry, 'extension'>;

const GOOGLE = 'application/vnd.google-apps.';

const APP_BUNDLES = new Set(['application/vnd.appimage', 'application/x-iso9660-appimage', 'application/vnd.flatpak', 'application/vnd.flatpak.ref']);

const PACKAGES = new Set([
	...APP_BUNDLES,
	'application/vnd.debian.binary-package',
	'application/x-deb',
	'application/x-rpm',
	'application/vnd.snap',
	'application/x-msi'
]);

const ARCHIVES = new Set([
	'application/zip',
	'application/vnd.rar',
	'application/x-7z-compressed',
	'application/x-tar',
	'application/gzip',
	'application/x-bzip2',
	'application/x-xz',
	'application/zstd',
	'application/x-compressed-tar',
	'application/x-bzip2-compressed-tar',
	'application/x-xz-compressed-tar',
	'application/x-zstd-compressed-tar'
]);

const DOCUMENT_PREFIXES = ['application/vnd.oasis.opendocument.', 'application/vnd.openxmlformats-officedocument.', 'application/vnd.ms-'];
const DOCUMENTS = new Set(['application/pdf', 'application/msword', 'application/rtf', 'application/epub+zip', 'text/csv', 'text/tab-separated-values']);

const TEXT_APPLICATIONS = new Set([
	'application/json',
	'application/xml',
	'application/yaml',
	'application/toml',
	'application/sql',
	'application/x-desktop',
	'application/x-ruby',
	'application/x-php',
	'application/x-perl',
	'application/x-fishscript',
	'application/x-powershell',
	'application/x-subrip',
	'application/vnd.dart'
]);

const PROGRAMS = new Set([
	'application/x-executable',
	'application/x-pie-executable',
	'application/x-sharedlib',
	'application/x-msdownload',
	'application/x-ms-dos-executable',
	'application/x-ms-ne-executable'
]);

const TRANSPARENT_IMAGES = new Set([
	'image/png',
	'image/apng',
	'image/svg+xml',
	'image/gif',
	'image/webp',
	'image/vnd.microsoft.icon',
	'image/avif',
	'application/x-font-type1'
]);

const PREVIEWS: Partial<Record<PreviewKind, string[]>> = {
	image: ['image/jpeg', 'image/png', 'image/apng', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml', 'image/vnd.microsoft.icon', 'image/avif'],
	video: ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'video/matroska'],
	audio: ['audio/mpeg', 'audio/vnd.wave', 'audio/ogg', 'audio/flac', 'audio/aac', 'audio/mp4', 'audio/webm'],
	markdown: ['text/markdown'],
	pdf: ['application/pdf']
};

const PREVIEW_BY_MIME = new Map(Object.entries(PREVIEWS).flatMap(([kind, types]) => types.map((type) => [type, kind as PreviewKind])));

const BRANDED_KINDS: Record<string, string> = {
	md: 'Markdown',
	json: 'JSON',
	ts: 'TypeScript',
	js: 'JavaScript',
	appimage: 'AppImage'
};

const NAMED_KINDS: Record<string, string> = {
	txt: 'rover-kind-txt',
	pdf: 'rover-kind-pdf',
	rs: 'rover-kind-rs',
	py: 'rover-kind-py',
	sh: 'rover-kind-sh',
	html: 'rover-kind-html',
	css: 'rover-kind-css',
	svelte: 'rover-kind-svelte',
	svg: 'rover-kind-svg'
};

function isText(mime: string) {
	return mime.startsWith('text/') || TEXT_APPLICATIONS.has(mime) || mime.endsWith('+json') || mime.endsWith('+xml');
}

function isDocument(mime: string) {
	return DOCUMENTS.has(mime) || DOCUMENT_PREFIXES.some((prefix) => mime.startsWith(prefix));
}

export const googleMime = (kind: DocumentKind) => `${GOOGLE}${kind}`;

export function googleDocument({ mimeType }: Pick<FileEntry, 'mimeType'>): DocumentKind | null {
	return mimeType?.startsWith(GOOGLE) ? (mimeType.slice(GOOGLE.length) as DocumentKind) : null;
}

export function fileKind({ isDir, mimeType }: KindSource): FileKind {
	if (isDir) return 'folder';
	if (!mimeType) return 'file';
	if (mimeType.startsWith(GOOGLE)) return 'document';
	if (mimeType.startsWith('image/')) return 'image';
	if (mimeType.startsWith('video/')) return 'video';
	if (mimeType.startsWith('audio/')) return 'audio';
	if (PACKAGES.has(mimeType)) return 'package';
	if (ARCHIVES.has(mimeType)) return 'archive';
	if (isDocument(mimeType)) return 'document';
	if (isText(mimeType) || PROGRAMS.has(mimeType)) return 'code';
	return 'file';
}

export function previewKind({ isDir, mimeType, locked }: ContentSource): PreviewKind {
	if (isDir) return 'folder';
	if (!mimeType || locked) return 'none';
	return PREVIEW_BY_MIME.get(mimeType) ?? (isText(mimeType) ? 'text' : 'none');
}

export function isPrintable({ isDir, mimeType, locked }: ContentSource) {
	if (isDir || !mimeType || locked) return false;
	return mimeType === 'application/pdf' || PREVIEW_BY_MIME.get(mimeType) === 'image' || isText(mimeType);
}

export function isImage(entry: KindSource) {
	return fileKind(entry) === 'image';
}

export function mayBeTransparent({ mimeType }: KindSource) {
	return Boolean(mimeType && (mimeType.startsWith('font/') || TRANSPARENT_IMAGES.has(mimeType)));
}

export function isAppBundle({ mimeType }: KindSource) {
	return Boolean(mimeType && APP_BUNDLES.has(mimeType));
}

export function kindLabel(entry: LabelSource) {
	if (entry.isDir) return t('rover-kind-folder');
	const google = googleDocument(entry);
	if (google) return t('rover-kind-google', { kind: google });
	const extension = (entry.extension ?? '').toLowerCase();
	const branded = BRANDED_KINDS[extension];
	if (branded) return branded;
	const named = NAMED_KINDS[extension];
	if (named) return t(named);
	const kind = fileKind(entry);
	const category = kind === 'folder' || kind === 'code' ? 'file' : kind;
	return extension ? t('rover-kind-extension', { kind: category, extension: extension.toUpperCase() }) : t('rover-kind', { kind: category });

}
