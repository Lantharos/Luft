import { group } from "./listing/grouping.ts";
import { createListings } from "./folder/listings.ts";
import { fileKind } from "./files/classify.ts";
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
import { feed, post } from "@lantharos/adler/shell";
import { printAction } from "./connections/apps.tsx";
import { cloudListing, openLocked, isCloudDocument, documentShortcut } from "./connections/index.ts";
import { selection } from "./files/state.ts";
import { trashes } from "./files/trash.ts";
import type { Look } from "./listing/types.ts";
import { focusSearch, localized, searchFocused, textFocused, dialogOpen, t, formats } from "@lantharos/kontur";

/** What the folders, drives and files Rover lists are drawn with. */
export type PlaceIcon =
  | "folder"
  | "folder-documents"
  | "folder-download"
  | "folder-music"
  | "folder-pictures"
  | "folder-videos"
  | "user-home"
  | "user-trash"
  | "document-open-recent"
  | "drive-harddisk"
  | "media-removable"
  | "network-workgroup"
  | "server"
  | "cloud"
  | "lock-open"
  | "smartphone"
  | "camera"
  | "text-x-generic"
  | "image-x-generic"
  | "audio-x-generic"
  | "video-x-generic"
  | "package-x-generic";

export interface Place {
  uri: string;
  name: string;
  icon: PlaceIcon;
}

export interface Entry extends Place {
  directory: boolean;
  archive?: boolean;
  mimeType?: string | null;
  look?: Look;
  locked: boolean;
  /** An encrypted folder that’s open. */
  unlocked?: true;
  hidden: boolean;
  kind: string;
  thumbnail: string | null;
  size: string | null;
  bytes: number;
  timestamp: number;
  original: string | null;
  location?: string;
  trash?: { uri: string; root: string; deleted: number | null };
}

export type View = "list" | "grid" | "columns";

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

/** The folder something is in. */
export function parentOf(uri: string) {
  const folder = uri.slice(0, uri.lastIndexOf("/"));
  return folder.endsWith("/") ? folder + "/" : folder;
}

/** Whether something is a file or folder of its own, and not somewhere that gathers others, like the trash. */
export const isPlace = (uri: string | undefined) => !!uri && !/^(trash|recent|network):/.test(uri);

/** What in a folder leads to something further down in it. */
function towards(folder: string, uri: string) {
  const inside = folder.replace(/\/?$/, "/");
  if (uri.length > inside.length && uri.startsWith(inside)) return inside + uri.slice(inside.length).split("/")[0];
}

interface Folder {
  address: string;
  path: Place[];
  parent: string | null;
  /** The file it was opened for. */
  reveal: string | null;
}

interface Survey {
  uri: string;
  free: string | null;
  /** Whether what’s deleted here is gone for good. */
  trashless: boolean;
}

export function label(place: Place) {
  if (place.icon === "user-trash") return t("rover-place-trash");
  if (place.uri === "recent:///") return t("rover-place-recent");
  if (place.icon === "user-home") return t("rover-place-home");
  if (place.icon === "drive-harddisk") return t("rover-place-computer");
  return place.name;
}

const clock = localized((formats) => new Intl.DateTimeFormat(formats, { timeStyle: "short" }));
const weekday = localized(
  (formats) => new Intl.DateTimeFormat(formats, { weekday: "long", hour: "numeric", minute: "numeric" }),
);
const day = localized((formats) => new Intl.DateTimeFormat(formats, { month: "short", day: "numeric" }));
const date = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium" }));

/** A moment as precisely as it still matters: the time today, the date once it’s older. */
export function when(seconds: number) {
  const then = new Date(seconds * 1000);
  const now = new Date();
  const midnight = (moment: Date) => new Date(moment).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  if (days <= 0) return clock().format(then);
  if (days === 1) return t("ui-time-yesterday", { time: clock().format(then) });
  if (days < 7) return weekday().format(then);
  return (then.getFullYear() === now.getFullYear() ? day : date)().format(then);
}

export function kind(entry: Entry) {
  return entry.directory ? t("rover-kind-folder") : entry.kind;
}

function listedTime(entry: Entry) {
  return entry.trash ? (entry.trash.deleted ?? 0) : entry.timestamp;
}

const collator = localized((_, language) => new Intl.Collator(language, { numeric: true }));

export function fileOrder(special = () => false) {
  type Field = "name" | "kind" | "size" | "modified";
  const [normalField, setNormalField] = createSignal<Field>("name");
  const [specialField, setSpecialField] = createSignal<Field>("modified");
  const [normalDirection, setNormalDirection] = createSignal(false);
  const [specialDirection, setSpecialDirection] = createSignal(true);
  const descending = () => (special() ? specialDirection() : normalDirection());
  const sort = () => (special() ? specialField() : normalField());
  const sortBy = (field: Field) => (special() ? setSpecialField : setNormalField)(field);
  const reverse = (value: boolean) => (special() ? setSpecialDirection : setNormalDirection)(value);
  function order(entries: Entry[]) {
    const field = sort();
    const direction = descending() ? -1 : 1;
    const byDate = special();
    if (byDate ? field === "modified" && direction === -1 : field === "name" && direction === 1) return entries;
    const compare = collator();
    return entries.slice().sort((a, b) => {
      if (!byDate && a.directory !== b.directory) return a.directory ? -1 : 1;
      const primary =
        field === "kind"
          ? compare.compare(a.location ?? kind(a), b.location ?? kind(b))
          : field === "size"
            ? a.bytes - b.bytes
            : field === "modified"
              ? listedTime(a) - listedTime(b)
              : 0;
      return direction * (primary || compare.compare(a.name, b.name));
    });
  }
  const [groupBy, setGroup] = createSignal<"none" | "kind" | "date">("none");
  function grouped(filtered: Entry[], enabled = true) {
    return group(
      filtered,
      enabled ? groupBy() : "none",
      sort() === "modified" && !descending(),
      (entry) => fileKind({ isDir: entry.directory, mimeType: entry.mimeType ?? null }),
      (entry) => listedTime(entry) || null,
      t,
      (seconds) => new Date(seconds * 1000).toLocaleString(formats(), { month: "long" }),
    );
  }
  const folderSort = {
    sort: normalField,
    sortBy: setNormalField,
    descending: normalDirection,
    reverse: setNormalDirection,
  };
  return { order, grouped, sort, sortBy, descending, reverse, groupBy, setGroup, folderSort };
}

export function browser() {
  const folder = feed<Folder>("folder");
  const places = feed<Place[]>("places");
  const listings = createListings();
  const current = createMemo(() => folder()?.path.at(-1));
  const location = createMemo(() => current()?.uri);
  const listing = createMemo(() => listings.of(location()));
  const loaded = createMemo(() => !!listing());
  const entries = createMemo(() => listing()?.entries ?? []);
  const surveyed = feed<Survey>("folder.survey");
  const survey = createMemo(() => (surveyed()?.uri === location() ? surveyed() : undefined));
  const home = createMemo(() => !!location() && places()?.find(({ icon }) => icon === "user-home")?.uri === location());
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
    post("visit", to.uri);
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
    if (path) untrack(() => listings.keep(path.map(({ uri }) => uri)));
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

  const reload = () => post("folder.refresh", null);

  function activate(entry: Entry) {
    if (trash()) return;
    if (openLocked(app, entry)) return;
    if (entry.directory) visit(entry.uri);
    else if (entry.archive && isPlace(location()) && chosen.find(entry.uri))
      post("rover.launchWith", [entry.uri, null]);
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
    listings,
    arrange,
    entries,
    loaded,
    error: () => listing()?.error,
    survey,
    reload,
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
          return key.shift ? app.copyPaths() : app.copy(false);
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
    if (key.key === "F5") reload();
    if (!key.repeat && key.key === "F2") return app.rename();
    if (!key.repeat && key.key === "Delete") return app.remove();
  });
  return app;
}

export type Browser = ReturnType<typeof browser>;
