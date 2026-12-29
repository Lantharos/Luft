import { createEffect, createSignal, untrack } from "@lantharos/adler";
import { computer } from "./sections/shared";

export function launchPath() {
  return computer()
    .page?.replace(/^luft-settings:(\/\/)?/, "")
    .split(/[?#]/)[0]
    ?.replace(/\/+$/, "");
}

const [requested, request] = createSignal<string | undefined>(undefined);

export function requestSection(path?: string) {
  request(path && !computer().hidden.includes(path) ? path : undefined);
}

export function takeSection(path: string) {
  if (untrack(requested) !== path) return false;
  request(undefined);
  return true;
}

export function onSection(path: string, open: () => void) {
  createEffect(() => {
    if (requested() !== path) return;
    request(undefined);
    untrack(open);
  });
}
