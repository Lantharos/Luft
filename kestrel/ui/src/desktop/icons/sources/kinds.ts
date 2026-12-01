export type Tone = 'folder' | 'file' | 'media' | 'code' | 'archive' | 'package' | 'document' | 'drive' | 'place';

const PACKAGES = new Set([
  'application/vnd.appimage', 'application/x-iso9660-appimage', 'application/vnd.flatpak', 'application/vnd.flatpak.ref',
  'application/vnd.debian.binary-package', 'application/x-deb', 'application/x-rpm', 'application/vnd.snap', 'application/x-msi',
]);
const ARCHIVES = new Set([
  'application/zip', 'application/vnd.rar', 'application/x-7z-compressed', 'application/x-tar', 'application/gzip', 'application/x-bzip2',
  'application/x-xz', 'application/zstd', 'application/x-compressed-tar', 'application/x-bzip2-compressed-tar', 'application/x-xz-compressed-tar',
  'application/x-zstd-compressed-tar',
]);
const DOCUMENT_PREFIXES = ['application/vnd.oasis.opendocument.', 'application/vnd.openxmlformats-officedocument.', 'application/vnd.ms-'];
const DOCUMENTS = new Set(['application/pdf', 'application/msword', 'application/rtf', 'application/epub+zip', 'text/csv', 'text/tab-separated-values']);
const TEXT_APPLICATIONS = new Set([
  'application/json', 'application/xml', 'application/yaml', 'application/toml', 'application/sql', 'application/x-desktop', 'application/x-ruby',
  'application/x-php', 'application/x-perl', 'application/x-fishscript', 'application/x-powershell', 'application/x-subrip', 'application/vnd.dart',
]);
const PROGRAMS = new Set([
  'application/x-executable', 'application/x-pie-executable', 'application/x-sharedlib', 'application/x-msdownload',
  'application/x-ms-dos-executable', 'application/x-ms-ne-executable',
]);
const PICTURES = new Set(['image/jpeg', 'image/png', 'image/apng', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml', 'image/vnd.microsoft.icon', 'image/avif', 'image/heif', 'image/jxl', 'image/tiff']);

const isText = (type: string) => type.startsWith('text/') || TEXT_APPLICATIONS.has(type) || type.endsWith('+json') || type.endsWith('+xml');

export function toneOf(type: string, directory: boolean): Tone {
  if (directory) return 'folder';
  if (type.startsWith('image/') || type.startsWith('video/') || type.startsWith('audio/')) return 'media';
  if (PACKAGES.has(type)) return 'package';
  if (ARCHIVES.has(type)) return 'archive';
  if (DOCUMENTS.has(type) || DOCUMENT_PREFIXES.some(prefix => type.startsWith(prefix))) return 'document';
  if (isText(type) || PROGRAMS.has(type)) return 'code';
  return 'file';
}

export const decodesAsPicture = (type: string): boolean => PICTURES.has(type);
