import { batch, createEffect, createSignal, untrack, type Accessor } from "@lantharos/adler";
import {
  folderViews,
  keepFolderView,
  keepLayout,
  layout,
  places,
  type Column,
  type Entry,
  type Layout,
  type Place,
  type View,
} from "../commands.ts";
import { mostlyMedia } from "../listing/gallery.ts";
import type { Browser } from "../model.ts";

const orders = { name: "name", type: "kind", date: "modified", size: "size" } as const;
const saved = { name: "name", kind: "type", modified: "date", size: "size" } as const;
export const sizes = [56, 72, 88, 112, 136, 168, 208];
export const defaults: Column[] = [
  { id: "date", width: 150, visible: true },
  { id: "size", width: 84, visible: true },
  { id: "kind", width: 132, visible: true },
];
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
  const kept = untrack(layout);
  const views = untrack(folderViews);
  const [fields, setFields] = createSignal(kept.listColumns?.length ? kept.listColumns : defaults);
  const sizing = gridSize();
  const modes = new Map<string, View>();
  batch(() => {
    app.setGroup(kept.groupBy ?? "none");
    app.showDetails(kept.detailsOpen ?? false);
    app.showHidden(kept.showHidden ?? false);
    app.folderSort.sortBy(orders[kept.sortBy ?? "name"]);
    app.folderSort.reverse(kept.sortAsc === false);
    if (kept.gridSize && sizes.includes(kept.gridSize)) sizing.setGrid(kept.gridSize);
  });
  createEffect(() => {
    const uri = app.location();
    const loaded = app.loaded();
    const named = places();
    if (!uri || app.special()) return;
    untrack(() => {
      if (app.mode() === "columns") return;
      const { address } = app.folder()!;
      const known = modes.get(address) ?? views[address];
      if (known || loaded) app.show(known ?? defaultView(uri, app.entries(), named));
    });
  });
  let last = "";
  createEffect(() => {
    if (!app.location()) return;
    const value: Layout = {
      groupBy: app.groupBy(),
      listColumns: fields(),
      detailsOpen: app.details(),
      showHidden: app.hidden(),
      gridSize: sizing.grid(),
      sortBy: saved[app.folderSort.sort()],
      sortAsc: !app.folderSort.descending(),
    };
    const next = JSON.stringify(value);
    if (last && last !== next) void keepLayout(value);
    last = next;
  });
  function view(mode: View) {
    const path = app.folder()?.address;
    if (!path || app.special()) return;
    app.show(mode);
    modes.set(path, mode);
    void keepFolderView(path, mode);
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
