import { createEffect, createSignal, launch, open, untrack, type Launch } from "@lantharos/adler";
import { dialogOpen } from "@lantharos/kontur";
import { allowedPath } from "./visibility";

/** Files of themes that wait to be looked at. */
export const [themeFiles, setThemeFiles] = createSignal<string[]>([]);

/** The path a launch asks for, such as `appearance/themes`. */
function pathOf({ arguments: given, files }: Launch) {
  const themes = files.filter((file) => file.toLowerCase().endsWith(".luft-theme"));
  if (themes.length) {
    if (allowedPath("appearance/themes")) setThemeFiles((queue) => [...queue, ...themes]);
    return "appearance/themes";
  }
  const path = given.find((argument) => !argument.startsWith("-"))?.replace(/^luft-settings:\/*|[?#].*$|\/+$/g, "");
  if (path === "extensions" || path?.startsWith("extensions/")) {
    if (allowedPath(path)) open("schelf:installed/" + path.split("/").map(encodeURIComponent).join("/"));
    return;
  }
  return path || undefined;
}

let seen: Launch | undefined;

/** The path Settings was started with, the first time this is asked. */
export function startPath() {
  if (seen) return;
  seen = launch();
  return pathOf(seen);
}

/** Opens what other apps ask to see, once no dialog is in the way. */
export function followLaunches(show: (path?: string) => void) {
  const waiting: Launch[] = [];
  createEffect(() => {
    const latest = launch();
    if (latest !== seen) waiting.push(latest);
    seen = latest;
    if (!dialogOpen()) untrack(() => waiting.splice(0).forEach((launch) => show(pathOf(launch))));
  });
}

const [requested, request] = createSignal<string | undefined>(undefined);

export function requestSection(path?: string) {
  request(path && allowedPath(path) ? path : undefined);
}

/** Opens a part of a page when that is what was asked for. */
export function onSection(path: string, open: () => void) {
  createEffect(() => {
    if (requested() !== path) return;
    request(undefined);
    untrack(open);
  });
}
