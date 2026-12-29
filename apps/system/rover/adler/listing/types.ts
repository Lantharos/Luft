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
