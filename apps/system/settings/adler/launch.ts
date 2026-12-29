import { allowedPath } from "./visibility";
import { createEffect, createSignal, untrack } from "@lantharos/adler";

export const [themeFiles, setThemeFiles] = createSignal<string[]>([]);
export function launchPath(args: string[]) {
  const files = args.filter((arg) => arg.startsWith("/") && arg.toLowerCase().endsWith(".luft-theme"));
  if (files.length) {
    if (allowedPath("appearance/themes")) setThemeFiles((queue) => [...queue, ...files]);
    return "appearance/themes";
  }
  return args[0];
}

const [requested, request] = createSignal<string | undefined>(undefined);

export function requestSection(path?: string) {
  request(path && allowedPath(path) ? path : undefined);
}

export function onExtension(select: (id: string) => void) {
  createEffect(() => {
    const path = requested();
    if (!path?.startsWith("extensions/")) return;
    request(undefined);
    select(path.slice("extensions/".length).toLowerCase());
  });
}

export function onSection(path: string, open: () => void) {
  createEffect(() => {
    if (requested() !== path) return;
    request(undefined);
    untrack(open);
  });
}
