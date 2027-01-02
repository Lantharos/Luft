import type { Kind } from "../commands.ts";

/** What is looked at in the same way, one after the other. */
export type Group = "visual" | "audio" | "document" | "font";

const GROUPS: Record<Kind, Group> = {
  image: "visual",
  video: "visual",
  audio: "audio",
  document: "document",
  font: "font",
};

export const groupOf = (kind: Kind) => GROUPS[kind];

const ending = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? dot : name.length;
};

/** What a file's name ends in, such as `jpg`. */
export const extension = (name: string) => name.slice(ending(name) + 1).toLowerCase();

/** A file's name without its ending. */
export const stem = (name: string) => name.slice(0, ending(name));

export const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const parent = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

export const uriOf = (path: string) => "file://" + path.split("/").map(encodeURIComponent).join("/");
export const pathOf = (uri: string) => decodeURIComponent(uri.slice(uri.indexOf("/", "file://".length)));
