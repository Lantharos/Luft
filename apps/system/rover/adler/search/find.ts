import { after, batch, createEffect, createMemo, createSignal, onCleanup } from "@lantharos/adler";
import { search as searchFiles, stopSearch, type Hit, type SearchKind, type SearchQuery } from "../commands.ts";
import type { Browser } from "../model.ts";

const LIMIT = 2000;
const DAY = 86400;
const MB = 1000000;

export const kinds = ["any", "folder", "document", "image", "video", "audio", "archive", "code"] as const satisfies (
  "any" | SearchKind
)[];
export type Kind = (typeof kinds)[number];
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

/** How long to wait for more typing, in milliseconds. */
const DELAY = 175;

/** Looks through the open folder and everything below it for as long as its page is shown. */
export function find(app: Browser) {
  const [kind, setKind] = createSignal<Kind>("any");
  const [period, setPeriod] = createSignal<Period>("any");
  const [size, setSize] = createSignal<Size>("any");
  const [contents, setContents] = createSignal(false);
  const [below, setBelow] = createSignal<Hit[]>([]);
  const [busy, setBusy] = createSignal(false);
  const [cut, setCut] = createSignal(false);

  /** Shows what a search finds in place of what the last one found, as it comes. */
  async function look(query: SearchQuery, current: () => boolean) {
    let hits: Hit[] = [];
    const more = await searchFiles(query, (found) => {
      if (!current()) return;
      hits = hits.concat(found);
      setBelow(hits);
    });
    if (!current()) return;
    batch(() => {
      setBelow(hits);
      setBusy(false);
      setCut(more);
    });
  }

  const filtered = () => kind() !== "any" || period() !== "any" || size() !== "any";
  const asked = createMemo(() => !!app.query().trim() || filtered());
  const entries = createMemo<Hit[]>(() => {
    if (!asked()) return [];
    if (filtered()) return below();
    const here = app.matches().filter((entry) => !entry.locked);
    const known = new Set(here.map((entry) => entry.uri));
    return [...here, ...below().filter((hit) => !known.has(hit.uri))].slice(0, LIMIT);
  });

  createEffect(() => {
    const chosen = kind();
    const query: SearchQuery = {
      root: app.location()!,
      text: app.query().trim(),
      showHidden: app.hidden(),
      contents: contents(),
      kinds: chosen === "any" ? [] : [chosen],
      modifiedAfter: period() === "any" ? null : Math.floor(Date.now() / 1000) - periods[period()] * DAY,
      minSize: null,
      maxSize: null,
      ...sizes[size()],
    };
    setBusy(asked());
    if (!asked()) return;
    let current = true;
    onCleanup(after(DELAY, () => look(query, () => current)));
    onCleanup(() => {
      current = false;
      void stopSearch();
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
