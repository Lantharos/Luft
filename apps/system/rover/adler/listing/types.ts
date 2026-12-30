import { colors } from "@luft/porcelain";
import { folderTint } from "../navigation/look.tsx";
import { fileKind, type FileKind } from "../../src/lib/utils/classify.ts";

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

export function fileMark(name: string) {
  if (/\.(csv|tsv|xls[mx]?|ods)$/i.test(name)) return { icon: "x-office-spreadsheet", color: folderTint("green") };
  if (/\.(ppt[mx]?|ppsx|odp)$/i.test(name)) return { icon: "x-office-presentation", color: folderTint("orange") };
  if (/\.(doc[mx]?|odt|rtf)$/i.test(name)) return { icon: "x-office-document", color: folderTint("blue") };
  if (/\.(html?|xhtml)$/i.test(name)) return { icon: "text-html", color: fileTints.code };
  if (/\.(md|mdx|markdown)$/i.test(name)) return { icon: "x-office-document", color: fileTints.document };
}

export const symbols: Record<FileKind, string> = {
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
