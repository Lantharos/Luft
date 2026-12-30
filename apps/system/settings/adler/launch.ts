import { allowedPath } from "./visibility";
import { createEffect, createSignal, open, untrack } from "@lantharos/adler";

export const [themeFiles, setThemeFiles] = createSignal<string[]>([]);
export function launchPath(args: string[]) {
  const files = args.filter((arg) => arg.startsWith("/") && arg.toLowerCase().endsWith(".luft-theme"));
  if (files.length) {
    if (allowedPath("appearance/themes")) setThemeFiles((queue) => [...queue, ...files]);
    return "appearance/themes";
  }
  const path = args[0];
  if (path === "extensions" || path?.startsWith("extensions/")) {
    if (allowedPath(path))
      open("schelf:installed/extensions" + (path.includes("/") ? "/" + encodeURIComponent(path.slice(11)) : ""));
    return;
  }
  return path;
}

const [requested, request] = createSignal<string | undefined>(undefined);

export function requestSection(path?: string) {
  request(path && allowedPath(path) ? path : undefined);
}

export function onSection(path: string, open: () => void) {
  createEffect(() => {
    if (requested() !== path) return;
    request(undefined);
    untrack(open);
  });
}
