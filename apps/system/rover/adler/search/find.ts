import { after, batch, createEffect, createMemo, createSignal, onCleanup } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { FileKind } from "../files/classify.ts";
import type { Browser, Entry } from "../model.ts";

export interface Hit extends Entry {
  /** The line that matched inside a file. */
  snippet?: string;
}

interface Results {
  id: number;
  items: Hit[];
  done: boolean;
  truncated: boolean;
}

const LIMIT = 2000;
const DAY = 86400;
const MB = 1000000;

export const kinds = ["any", "folder", "document", "image", "video", "audio", "archive", "code"] as const;
export type Kind = "any" | FileKind;
/** How many days back each period goes. */
export const periods = { any: 0, day: 1, week: 7, month: 30, year: 365 };
export const sizes = {
  any: {},
  small: { maxSize: MB - 1 },
  medium: { minSize: MB, maxSize: 100 * MB },
  large: { minSize: 100 * MB + 1 },
};
export type Period = keyof typeof periods;
export type Size = keyof typeof sizes;

let serial = 0;

/** Looks through the open folder and everything below it for as long as its page is shown. */
export function find(app: Browser) {
  const [kind, setKind] = createSignal<Kind>("any");
  const [period, setPeriod] = createSignal<Period>("any");
  const [size, setSize] = createSignal<Size>("any");
  const [contents, setContents] = createSignal(false);
  const [below, setBelow] = createSignal<Hit[]>([]);
  const [busy, setBusy] = createSignal(false);
  const [cut, setCut] = createSignal(false);
  const results = feed<Results>("rover.results");

  const filtered = () => kind() !== "any" || period() !== "any" || size() !== "any";
  const asked = createMemo(() => !!app.query().trim() || filtered());
  const entries = createMemo<Hit[]>(() => {
    if (!asked()) return [];
    if (filtered()) return below();
    const here = app.matches().filter((entry) => !entry.locked);
    const known = new Set(here.map((entry) => entry.uri));
    return [...here, ...below().filter((hit) => !known.has(hit.uri))].slice(0, LIMIT);
  });

  let id = 0;
  let fresh = false;
  createEffect(() => {
    const chosen = kind();
    const query = {
      root: app.location(),
      text: app.query().trim(),
      showHidden: app.hidden(),
      contents: contents(),
      kinds: chosen === "any" ? [] : [chosen],
      modifiedAfter: period() === "any" ? null : Math.floor(Date.now() / 1000) - periods[period()] * DAY,
      ...sizes[size()],
    };
    id = ++serial;
    fresh = true;
    setBusy(asked());
    if (!asked()) return;
    onCleanup(after(175, () => post("rover.search", [id, query])));
    onCleanup(() => post("rover.search", null));
  });
  createEffect(() => {
    const page = results();
    if (page?.id !== id) return;
    const replace = fresh;
    fresh = false;
    batch(() => {
      setBelow((hits) => (replace ? page.items : hits.concat(page.items)));
      setBusy(!page.done);
      setCut(page.truncated);
    });
  });
  app.showFound({ entries, busy, cut });
  onCleanup(() => app.showFound(null));

  function reset() {
    batch(() => {
      setKind("any");
      setPeriod("any");
      setSize("any");
      setContents(false);
      app.search("");
    });
  }
  return { kind, setKind, period, setPeriod, size, setSize, contents, setContents, asked, busy, reset };
}

export type Search = ReturnType<typeof find>;
