export type FileKind = "folder" | "file" | "image" | "video" | "audio" | "archive" | "document" | "package" | "code";
type KindSource = { isDir: boolean; mimeType: string | null };

export const GOOGLE = "application/vnd.google-apps.";

export const APP_BUNDLES = new Set([
  "application/vnd.appimage",
  "application/x-iso9660-appimage",
  "application/vnd.flatpak",
  "application/vnd.flatpak.ref",
]);

const PACKAGES = new Set([
  ...APP_BUNDLES,
  "application/vnd.debian.binary-package",
  "application/x-deb",
  "application/x-rpm",
  "application/vnd.snap",
  "application/x-msi",
]);

const ARCHIVES = new Set([
  "application/zip",
  "application/vnd.rar",
  "application/x-7z-compressed",
  "application/x-tar",
  "application/gzip",
  "application/x-bzip2",
  "application/x-xz",
  "application/zstd",
  "application/x-compressed-tar",
  "application/x-bzip2-compressed-tar",
  "application/x-xz-compressed-tar",
  "application/x-zstd-compressed-tar",
]);

const DOCUMENT_PREFIXES = [
  "application/vnd.oasis.opendocument.",
  "application/vnd.openxmlformats-officedocument.",
  "application/vnd.ms-",
];
const DOCUMENTS = new Set([
  "application/pdf",
  "application/msword",
  "application/rtf",
  "application/epub+zip",
  "text/csv",
  "text/tab-separated-values",
]);

const TEXT_APPLICATIONS = new Set([
  "application/json",
  "application/xml",
  "application/yaml",
  "application/toml",
  "application/sql",
  "application/x-desktop",
  "application/x-ruby",
  "application/x-php",
  "application/x-perl",
  "application/x-fishscript",
  "application/x-powershell",
  "application/x-subrip",
  "application/vnd.dart",
]);

const PROGRAMS = new Set([
  "application/x-executable",
  "application/x-pie-executable",
  "application/x-sharedlib",
  "application/x-msdownload",
  "application/x-ms-dos-executable",
  "application/x-ms-ne-executable",
]);

export const IMAGE_PREVIEWS = [
  "image/jpeg",
  "image/png",
  "image/apng",
  "image/gif",
  "image/webp",
  "image/bmp",
  "image/svg+xml",
  "image/vnd.microsoft.icon",
  "image/avif",
];

export function printableType(mimeType: string | null | undefined) {
  if (!mimeType) return false;
  return mimeType === "application/pdf" || IMAGE_PREVIEWS.includes(mimeType) || isText(mimeType);
}

export function isText(mime: string) {
  return mime.startsWith("text/") || TEXT_APPLICATIONS.has(mime) || mime.endsWith("+json") || mime.endsWith("+xml");
}

function isDocument(mime: string) {
  return DOCUMENTS.has(mime) || DOCUMENT_PREFIXES.some((prefix) => mime.startsWith(prefix));
}

export function fileKind({ isDir, mimeType }: KindSource): FileKind {
  if (isDir) return "folder";
  if (!mimeType) return "file";
  if (mimeType.startsWith(GOOGLE)) return "document";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (PACKAGES.has(mimeType)) return "package";
  if (ARCHIVES.has(mimeType)) return "archive";
  if (isDocument(mimeType)) return "document";
  if (isText(mimeType) || PROGRAMS.has(mimeType)) return "code";
  return "file";
}
