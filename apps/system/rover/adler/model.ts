import {
  after,
  batch,
  createEffect,
  createMemo,
  createSignal,
  feed,
  forgetImage,
  onCleanup,
  open,
  post,
} from "@lantharos/adler";
import { focusSearch, t } from "@luft/porcelain";

export interface Place {
  uri: string;
  name: string;
  icon: string;
}

export interface Entry extends Place {
  directory: boolean;
  hidden: boolean;
  kind: string;
  thumbnail: string | null;
  size: string | null;
  modified: string | null;
}

interface Folder {
  path: Place[];
  parent: string | null;
  entries: Entry[];
  error: string | null;
  free: string | null;
}

export function label(place: Place) {
  if (place.icon === "user-home") return t("rover-place-home");
  if (place.icon === "drive-harddisk") return t("rover-place-computer");
  return place.name;
}

export function kind(entry: Entry) {
  return entry.directory ? t("rover-kind-folder") : entry.kind;
}

export function browser() {
  const folder = feed<Folder>("folder");
  const places = feed<Place[]>("places");
  const invalidated = feed<string[]>("invalidated");
  createEffect(() => invalidated()?.forEach(forgetImage));
  const current = createMemo(() => folder()?.path.at(-1));
  const location = createMemo(() => current()?.uri);
  const [query, search] = createSignal("");
  const [hidden, showHidden] = createSignal(false);
  const [list, showList] = createSignal(false);
  const [details, showDetails] = createSignal(true);
  const [descending, reverse] = createSignal(false);
  const [selection, select] = createSignal<string | null>(null);
  const [previous, setPrevious] = createSignal<string[]>([]);
  const [next, setNext] = createSignal<string[]>([]);

  const files = createMemo(() => {
    const needle = query().trim().toLowerCase();
    const all = hidden();
    const entries = (folder()?.entries ?? []).filter(
      (file) => (all || !file.hidden) && (!needle || file.name.toLowerCase().includes(needle)),
    );
    if (!descending()) return entries;
    const first = entries.findIndex((file) => !file.directory);
    if (first <= 0) return entries.reverse();
    return [...entries.slice(0, first).reverse(), ...entries.slice(first).reverse()];
  });
  const selectedIndex = createMemo(() => {
    const uri = selection();
    return uri ? files().findIndex((entry) => entry.uri === uri) : -1;
  });
  const selected = createMemo(() => files()[selectedIndex()]);

  function visit(uri: string) {
    focusSearch(false);
    const here = location();
    if (!here || here === uri) return;
    setPrevious([...previous(), here]);
    setNext([]);
    post("visit", uri);
  }

  function back() {
    const uri = previous().at(-1);
    if (!uri) return;
    setPrevious(previous().slice(0, -1));
    setNext([...next(), location()!]);
    post("visit", uri);
  }

  function forward() {
    const uri = next().at(-1);
    if (!uri) return;
    setNext(next().slice(0, -1));
    setPrevious([...previous(), location()!]);
    post("visit", uri);
  }

  function up() {
    const parent = folder()?.parent;
    if (parent) visit(parent);
  }

  function activate(entry: Entry) {
    if (entry.directory) visit(entry.uri);
    else open(entry.uri);
  }

  let pending: { uri: string; cancel: () => void } | undefined;
  function click(entry: Entry) {
    focusSearch(false);
    const double = pending?.uri === entry.uri && entry.uri === selection();
    pending?.cancel();
    if (double) {
      pending = undefined;
      activate(entry);
      return;
    }
    select(entry.uri);
    pending = {
      uri: entry.uri,
      cancel: after(400, () => {
        pending = undefined;
      }),
    };
  }
  onCleanup(() => pending?.cancel());
  createEffect(() => {
    location();
    batch(() => {
      focusSearch(false);
      search("");
      select(null);
    });
  });

  return {
    folder,
    places,
    current,
    location,
    files,
    selectedIndex,
    selected,
    query,
    search,
    hidden,
    showHidden,
    list,
    showList,
    details,
    showDetails,
    descending,
    reverse,
    select,
    previous,
    next,
    visit,
    back,
    forward,
    up,
    click,
    activate,
  };
}

export type Browser = ReturnType<typeof browser>;
