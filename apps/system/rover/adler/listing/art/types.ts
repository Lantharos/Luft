import type { Color } from "@lantharos/adler";
import { colors, type IconName } from "@lantharos/kontur";
import type { FolderLook } from "../../commands.ts";
import { fileKind, type FileKind } from "../../files/classify.ts";

/** The colours a folder can take. */
export const palette = {
  red: "#dc5855",
  orange: "#dc8534",
  yellow: "#d8a42f",
  green: "#55a86a",
  teal: "#34a7a3",
  blue: "#4589d3",
  purple: "#9771ca",
  pink: "#d16e9e",
};
export type FolderColor = keyof typeof palette;

/** The symbols a folder can carry on its front. */
export const folderMarks = [
  "folder",
  "star",
  "heart",
  "bookmark",
  "file-text",
  "download",
  "image",
  "video",
  "music",
  "monitor",
  "briefcase",
  "graduation-cap",
  "book-open",
  "code",
  "terminal",
  "flask-conical",
  "lightbulb",
  "palette",
  "pen-tool",
  "camera",
  "film",
  "headphones",
  "gamepad-2",
  "trophy",
  "dumbbell",
  "plane",
  "map",
  "mountain",
  "car",
  "house",
  "building-2",
  "wallet",
  "receipt",
  "shopping-bag",
  "gift",
  "calendar",
  "users",
  "baby",
  "dog",
  "cat",
  "leaf",
  "sun",
  "coffee",
  "utensils",
  "rocket",
  "cloud",
  "archive",
  "lock",
] as const;
export type FolderMark = (typeof folderMarks)[number];

/** The symbol somebody chose for a folder. */
export const folderMark = (look?: FolderLook | null) => folderMarks.find((mark) => mark === look?.icon);

export const folderTint = (name?: string | null): string | undefined => palette[name as FolderColor];

export const folderColor = colors.accent;
export const fileColor = colors.soft;
export const fileTints = {
  folder: folderColor,
  code: colors.secondary,
  image: colors.tertiary,
  video: folderTint("purple"),
  audio: folderTint("pink"),
  archive: folderTint("yellow"),
  package: folderTint("orange"),
  document: folderTint("teal"),
  file: fileColor,
};

export function classify(directory: boolean, mime: string | null | undefined) {
  return fileKind({ isDir: directory, mimeType: mime ?? null });
}

interface Mark {
  icon: IconName;
  color?: Color;
}

/** What files of a few well-known formats are drawn with. */
export function fileMark(name: string): Mark | undefined {
  if (/\.(csv|tsv|xls[mx]?|ods)$/i.test(name)) return { icon: "x-office-spreadsheet", color: folderTint("green") };
  if (/\.(ppt[mx]?|ppsx|odp)$/i.test(name)) return { icon: "x-office-presentation", color: folderTint("orange") };
  if (/\.(doc[mx]?|odt|rtf)$/i.test(name)) return { icon: "x-office-document", color: folderTint("blue") };
  if (/\.(html?|xhtml)$/i.test(name)) return { icon: "text-html", color: fileTints.code };
  if (/\.(md|mdx|markdown)$/i.test(name)) return { icon: "x-office-document", color: fileTints.document };
}

export const symbols: Record<FileKind, IconName> = {
  folder: "folder",
  image: "image",
  video: "video",
  document: "file-text",
  audio: "music",
  archive: "archive",
  code: "code",
  package: "package",
  file: "files",
};
