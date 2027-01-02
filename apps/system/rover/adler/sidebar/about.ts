import { createEffect, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { openEncrypted } from "../encryption/index.ts";
import type { Browser, Entry } from "../model.ts";
import { customize } from "./look.tsx";

const actions = {
  properties: (app: Browser, entry: Entry) => app.ask({ type: "inspect", entry, preview: false }),
  look: (_: Browser, entry: Entry) => customize([entry]),
  unlock: openEncrypted,
};
type Action = keyof typeof actions;

/** Does something with a file or folder that isn’t among the ones on screen. */
export const about = (uri: string, action: Action) => post("rover.about", [uri, action]);

export function followPlaces(app: Browser) {
  const found = feed<[Entry, Action]>("rover.about");
  const trashed = feed<[string[]]>("rover.trashed");
  createEffect(() => {
    const result = found();
    if (result) untrack(() => actions[result[1]](app, result[0]));
  });
  createEffect(() => {
    const uris = trashed()?.[0];
    if (!uris) return;
    untrack(() => (uris.length ? app.ask({ type: "empty", uris, all: true }) : app.visit("trash:///")));
  });
}
