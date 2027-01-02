import { t, type IconName } from "@lantharos/kontur";
import type { File } from "./commands.ts";

const ICONS: Record<string, IconName> = {
  md: "notebook-text",
  txt: "file-text",
  toml: "settings-2",
  json: "settings-2",
  yaml: "settings-2",
  yml: "settings-2",
  ini: "settings-2",
  conf: "settings-2",
  lock: "lock",
  css: "palette",
  scss: "palette",
  html: "globe",
  svg: "image",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
  ftl: "languages",
};

/** The symbol for a kind of file. */
export function iconOf(name: string): IconName {
  const ending = name.lastIndexOf(".");
  return ending < 0 ? "file-text" : (ICONS[name.slice(ending + 1).toLowerCase()] ?? "code");
}

export const nameOf = (path: string) => path.split("/").at(-1) || "/";
export const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

let home: string | null = null;
export const setHome = (path: string | null) => (home = path);

/** A path the way people write it, with ~ for their home folder. */
export const written = (path: string) =>
  home && (path === home || path.startsWith(home + "/")) ? "~" + path.slice(home.length) : path;

/** What a document is called, whether it is a file or not. */
export function titleOf({ path, number }: File) {
  if (path) return nameOf(path);
  return number > 1 ? t("draft-untitled-numbered", { number }) : t("draft-untitled");
}

/** A file the way the desktop passes it around. */
export const uriOf = (path: string) => "file://" + path.split("/").map(encodeURIComponent).join("/");
export const pathsOf = (uris: string[]) =>
  uris.filter((uri) => uri.startsWith("file://")).map((uri) => decodeURIComponent(uri.slice(7)));
