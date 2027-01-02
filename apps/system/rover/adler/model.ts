import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  onKey,
  open,
  shortcutKey,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { dialogOpen, focusSearch, searchFocused, textFocused } from "@lantharos/kontur";
import { folder, places, refresh, survey as surveyed, visit as openFolder, type Entry, type View } from "./commands.ts";
import { printAction } from "./connections/apps.tsx";
import { cloudListing, openLocked, isCloudDocument, documentShortcut } from "./connections/index.ts";
import { selection } from "./files/state.ts";
import { trashes } from "./files/trash.ts";
import { isPlace } from "./folder/entries.ts";
import { keepListings, listingOf } from "./folder/listings.ts";
import { fileOrder } from "./folder/order.ts";

/** Where someone was in a folder. */
export interface Spot {
  uri: string;
  scroll: number;
  marked: string[];
}

/** What a search has found so far, shown in place of what’s in the folder. */
export interface Found {
  entries: Accessor<Entry[]>;
  busy: Accessor<boolean>;
  /** Whether there was more than fits. */
  cut: Accessor<boolean>;
}

/** What in a folder leads to something further down in it. */
function towards(folder: string, uri: string) {
  const inside = folder.replace(/\/?$/, "/");
  if (uri.length > inside.length && uri.startsWith(inside)) return inside + uri.slice(inside.length).split("/")[0];
}

export function browser() {
  const current = createMemo(() => folder()?.path.at(-1));
  const location = createMemo(() => current()?.uri);
  const listing = createMemo(() => listingOf(location()));
  const loaded = createMemo(() => !!listing());
  const entries = createMemo(() => listing()?.entries ?? []);
  const survey = createMemo(() => (surveyed()?.uri === location() ? surveyed() : undefined));
  const home = createMemo(() => !!location() && places().find(({ icon }) => icon === "user-home")?.uri === location());
  const [query, search] = createSignal("");
  const [hidden, showHidden] = createSignal(false);
  const trash = createMemo(() => location() === "trash:///");
  const special = createMemo(() => trash() || location() === "recent:///");
  const [mode, show] = createSignal<View>("list");
  const view = createMemo(() => (special() ? "list" : mode()));
  const [details, showDetails] = createSignal(false);
  const ordering = fileOrder(special);
  const { sort, sortBy, descending, reverse, groupBy, setGroup } = ordering;
  const [previous, setPrevious] = createSignal<Spot[]>([]);
  const [next, setNext] = createSignal<Spot[]>([]);

  const { trashRoot, trashRoots, trashItems, chooseTrash } = trashes(trash, () => listing()?.entries);
  function emptyTrash() {
    if (trashItems().length) {
      chosen.ask({ type: "empty", uris: trashItems().map((entry) => entry.uri), all: true });
    }
  }

  const ordered = createMemo(() => ordering.order(trash() ? trashItems() : cloudListing(entries(), location())));
  /** What another folder shows, in the same order. */
  const arrange = (entries: Entry[], folder: string) =>
    ordering.order(cloudListing(entries, folder)).filter((entry) => hidden() || !entry.hidden);
  const filtered = createMemo(() => {
    const needle = query().trim().toLowerCase();
    const all = trash() || hidden();
    if (!needle) return all ? ordered() : ordered().filter((file) => !file.hidden);
    const tokens = needle.split(/\s+/);
    return ordered().filter((file) => {
      if (!all && file.hidden) return false;
      const name = file.name.toLowerCase();
      return tokens.every((token) => name.includes(token));
    });
  });
  const grouped = createMemo(() => ordering.grouped(filtered(), view() !== "columns"));
  const matches = createMemo(() => grouped().entries);
  const [found, showFound] = createSignal<Found | null>(null);
  const files = createMemo(() => found()?.entries() ?? matches());
  const sections = createMemo(() => (found() ? null : grouped().sections));
  const chosen = selection(files, location, () => !!survey()?.trashless);
  let reveal: { parent: string; uri: string } | undefined;
  let scroll = 0;
  /** Where to go in the folder that is on its way, and the one it was opened from. */
  let arrival: { to: Spot; from?: string } | undefined;
  const [landing, setLanding] = createSignal({ scroll: 0 });
  /** How far down to start, asked once for every folder. */
  function land() {
    const { scroll } = landing();
    landing().scroll = 0;
    return scroll;
  }
  const spot = (): Spot => ({ uri: location()!, scroll, marked: [...chosen.selection.marked()] });
  function go(to: Spot) {
    arrival = { to, from: location() };
    openFolder(to.uri);
  }
  function arrive(here: string | undefined) {
    const { to, from } = arrival?.to.uri === here ? arrival! : {};
    arrival = undefined;
    setLanding({ scroll: to?.scroll ?? 0 });
    const wanted = reveal?.parent === here ? reveal!.uri : folder()?.reveal;
    if (wanted) chosen.select(wanted);
    else if (to?.marked.length) chosen.choose(to.marked);
    else chosen.select((from && towards(here!, from)) || null);
    reveal = undefined;
  }

  function revealIn(parent: string, uri: string) {
    if (parent === location() && !query()) {
      focusSearch(false);
      chosen.select(uri);
      return;
    }
    reveal = { parent, uri };
    if (parent === location()) search("");
    else visit(parent);
  }
  createEffect(() => {
    const path = folder()?.path;
    if (path) untrack(() => keepListings(path.map(({ uri }) => uri)));
  });
  let shown: string | undefined;
  let cleared = false;
  createEffect(() => {
    const here = location();
    trashRoot();
    const text = query();
    hidden();
    untrack(() => {
      if (here !== shown) {
        shown = here;
        cleared = !!text;
        batch(() => {
          focusSearch(false);
          search("");
          arrive(here);
        });
      } else if (cleared) cleared = false;
      else if (reveal && !text) arrive(here);
      else chosen.select(null);
    });
  });
  function restore(to: Spot, previous: Spot[], next: Spot[]) {
    batch(() => {
      setPrevious(previous);
      setNext(next);
      if (location() !== to.uri) return go(to);
      setLanding({ scroll: to.scroll });
      chosen.choose(to.marked);
    });
  }

  function visit(uri: string) {
    focusSearch(false);
    const here = location();
    if (!here || here === uri) return;
    setPrevious([...previous(), spot()]);
    setNext([]);
    go({ uri, scroll: 0, marked: [] });
  }

  function back() {
    const to = previous().at(-1);
    if (!to) return;
    setPrevious(previous().slice(0, -1));
    setNext([...next(), spot()]);
    go(to);
  }

  function forward() {
    const to = next().at(-1);
    if (!to) return;
    setNext(next().slice(0, -1));
    setPrevious([...previous(), spot()]);
    go(to);
  }

  function up() {
    const parent = folder()?.parent;
    if (parent) visit(parent);
  }

  function activate(entry: Entry) {
    if (trash()) return;
    if (openLocked(app, entry)) return;
    if (entry.directory) visit(entry.uri);
    else if (entry.archive && isPlace(location()) && chosen.find(entry.uri)) void chosen.openWith(entry);
    else open(entry.uri);
  }

  const searching = createMemo(() => (searchFocused() || !!query().trim()) && isPlace(location()));
  const app = {
    folderSort: ordering.folderSort,
    special,
    trash,
    trashRoots,
    trashRoot,
    trashItems,
    chooseTrash,
    emptyTrash,
    searching,
    groupBy,
    setGroup,
    sections,
    folder,
    arrange,
    entries,
    loaded,
    error: () => listing()?.error,
    survey,
    places,
    current,
    location,
    home,
    matches,
    found,
    showFound,
    files,
    ...chosen,
    sort,
    sortBy,
    restore,
    spot,
    landing,
    land,
    scrolled: (offset: number) => (scroll = offset),
    query,
    search,
    hidden,
    showHidden,
    mode,
    view,
    show,
    details,
    showDetails,
    descending,
    reverse,
    previous,
    next,
    visit,
    revealIn,
    back,
    forward,
    up,
    activate,
  };
  onKey((key) => {
    if (textFocused() || dialogOpen() || app.dialog()) return;
    if (app.selectedEntries().some(isCloudDocument)) return documentShortcut(app, key, app.selectedEntries());
    const entry = app.selected();
    if (key.alt) {
      if (key.key === "Return" && !key.repeat) app.inspect(false);
      if (key.key === "Up") app.up();
      if (key.key === "Down" && entry?.directory) app.activate(entry);
      if (shortcutKey(key) === "p") app.showDetails(!app.details());
      return;
    }
    if (key.ctrl || key.logo) {
      if (key.repeat) return;
      switch (shortcutKey(key)) {
        case "space":
          if (entry) app.toggle(entry.uri);
          return;
        case "p":
          if (!key.shift && !app.inTrash()) printAction(app.selectedEntries())?.onClick?.();
          return;
        case "n":
          if (key.shift && !app.searching()) app.create("folder");
          return;
        case "c":
          return key.shift ? void app.copyPaths() : app.copy(false);
        case "z":
          return key.shift ? app.redo() : app.undo();
        case "y":
          return app.redo();
        case "x":
          return app.copy(true);
        case "v":
          if (!app.searching()) app.paste();
          return;
        case "d":
          if (key.shift) app.duplicate();
          return;
      }
      if (shortcutKey(key) === "h") app.showHidden(!app.hidden());
      return;
    }
    if (key.key === "F5") void refresh();
    if (!key.repeat && key.key === "F2") return app.rename();
    if (!key.repeat && key.key === "Delete") return app.remove();
  });
  return app;
}

export type Browser = ReturnType<typeof browser>;
