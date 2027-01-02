import { batch, createEffect, createSignal, untrack, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { mostlyMedia } from "../listing/gallery.ts";
import type { Browser, Entry, Place, View } from "../model.ts";

type Order = "name" | "type" | "date" | "size";
const orders = { name: "name", type: "kind", date: "modified", size: "size" } as const;
const saved = { name: "name", kind: "type", modified: "date", size: "size" } as const;
export const sizes = [56, 72, 88, 112, 136, 168, 208];
export type Column = { id: "date" | "size" | "kind"; width: number; visible: boolean };
export const defaults: Column[] = [
  { id: "date", width: 150, visible: true },
  { id: "size", width: 84, visible: true },
  { id: "kind", width: 132, visible: true },
];
interface Layout {
  groupBy: "none" | "kind" | "date" | null;
  listColumns: Column[] | null;
  detailsOpen: boolean | null;
  folderViewModes: Record<string, View> | null;
  gridSize: number | null;
  showHidden: boolean | null;
  sortBy: Order | null;
  sortAsc: boolean | null;
}

export function defaultView(uri: string, entries: Entry[], places: Place[]): View {
  const place = places.find((place) => place.uri === uri);
  const pictured = ["user-home", "folder-pictures", "folder-videos"].includes(place?.icon ?? "");
  return pictured || mostlyMedia(entries, (entry) => !entry.directory && !entry.hidden) ? "grid" : "list";
}

/** What shows folders the way someone left them. */
export type Arranged = Pick<
  Browser,
  | "location"
  | "loaded"
  | "entries"
  | "places"
  | "special"
  | "mode"
  | "show"
  | "details"
  | "showDetails"
  | "hidden"
  | "showHidden"
  | "groupBy"
  | "setGroup"
  | "folderSort"
> & { folder: Accessor<{ address: string } | undefined> };

export function preferences(app: Arranged) {
  const initial = feed<Layout>("rover.layout");
  const [fields, setFields] = createSignal(defaults);
  const sizing = gridSize();
  const modes = new Map<string, View>();
  createEffect(() => {
    const data = initial();
    if (!data) return;
    batch(() => {
      app.setGroup(data.groupBy ?? "none");
      app.showDetails(data.detailsOpen ?? false);
      if (data.listColumns?.length) setFields(data.listColumns);
      app.showHidden(data.showHidden ?? false);
      app.folderSort.sortBy(orders[data.sortBy ?? "name"]);
      app.folderSort.reverse(data.sortAsc === false);
      if (data.gridSize && sizes.includes(data.gridSize)) sizing.setGrid(data.gridSize);
    });
  });
  createEffect(() => {
    const uri = app.location(),
      layout = initial(),
      loaded = app.loaded();
    if (!uri || !layout) return;
    const places = app.places();
    if (!places || app.special()) return;
    untrack(() => {
      if (app.mode() === "columns") return;
      const { address } = app.folder()!;
      const known = modes.get(address) ?? layout.folderViewModes?.[address];
      if (known || loaded) app.show(known ?? defaultView(uri, app.entries(), places));
    });
  });
  let last = "";
  createEffect(() => {
    if (!initial() || !app.location()) return;
    const value = {
      groupBy: app.groupBy(),
      listColumns: fields(),
      detailsOpen: app.details(),
      showHidden: app.hidden(),
      gridSize: sizing.grid(),
      sortBy: saved[app.folderSort.sort()],
      sortAsc: !app.folderSort.descending(),
    };
    const next = JSON.stringify(value);
    if (last && last !== next) post("rover.layout", value);
    last = next;
  });
  function view(mode: View) {
    const path = app.folder()?.address;
    if (!path || app.special()) return;
    app.show(mode);
    modes.set(path, mode);
    post("rover.mode", [path, mode]);
  }
  const { grid, setGrid, zoom, zoomKey } = sizing;
  return { view, grid, setGrid, zoom, zoomKey, fields, setFields };
}

export type Sizing = ReturnType<typeof gridSize>;

function gridSize() {
  const [grid, setGrid] = createSignal(88);
  function zoom(by: number) {
    setGrid((size) => (by === 0 ? 88 : sizes[Math.max(0, Math.min(sizes.length - 1, sizes.indexOf(size) + by))]!));
  }
  function zoomKey(key: string) {
    if (["plus", "equal", "KP_Add"].includes(key)) zoom(1);
    if (["minus", "KP_Subtract"].includes(key)) zoom(-1);
    if (key === "0") zoom(0);
  }
  return { grid, setGrid, zoom, zoomKey };
}
