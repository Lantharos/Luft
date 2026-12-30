import { batch, createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { mostlyMedia } from "../../src/lib/file-manager/listing/gallery.ts";
import type { Browser, Entry, Place } from "../model.ts";

type Mode = "grid" | "list" | "columns";
type Order = "name" | "type" | "date" | "size";
const orders = { name: "name", type: "kind", date: "modified", size: "size" } as const;
const saved = { name: "name", kind: "type", modified: "date", size: "size" } as const;
const steps = [56, 72, 88, 112, 136, 168, 208];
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
  folderViewModes: Record<string, Mode> | null;
  gridSize: number | null;
  showHidden: boolean | null;
  sortBy: Order | null;
  sortAsc: boolean | null;
}

export function defaultView(uri: string, entries: Entry[], places: Place[]): Mode {
  const gallery = places.some((p) => p.uri === uri && (p.icon === "folder-pictures" || p.icon === "folder-videos"));
  return gallery || mostlyMedia(entries, (entry) => !entry.directory && !entry.hidden) ? "grid" : "list";
}

export function preferences(app: Browser, apply: (mode: Mode) => void, columns: () => boolean) {
  const initial = feed<Layout>("rover.layout");
  const [fields, setFields] = createSignal(defaults);
  const sizing = gridSize();
  const modes = new Map<string, Mode>();
  createEffect(() => {
    const data = initial();
    if (!data) return;
    batch(() => {
      app.setGroup(data.groupBy ?? "none");
      app.showDetails(data.detailsOpen ?? true);
      if (data.listColumns?.length) setFields(data.listColumns);
      app.showHidden(data.showHidden ?? false);
      app.folderSort.sortBy(orders[data.sortBy ?? "name"]);
      app.folderSort.reverse(data.sortAsc === false);
      if (data.gridSize && steps.includes(data.gridSize)) sizing.setGrid(data.gridSize);
    });
  });
  createEffect(() => {
    const uri = app.location(),
      layout = initial();
    if (!uri || !layout) return;
    const places = app.places();
    if (!places || app.special()) return;
    untrack(() => {
      if (columns()) return;
      const { address, entries } = app.folder()!;
      apply(modes.get(address) ?? layout.folderViewModes?.[address] ?? defaultView(uri, entries, places));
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
  function view(mode: Mode) {
    const path = app.folder()?.address;
    if (!path || app.special()) return;
    apply(mode);
    modes.set(path, mode);
    post("rover.mode", [path, mode]);
  }
  const { grid, zoom, zoomKey, smallest, largest } = sizing;
  return { view, grid, zoom, zoomKey, smallest, largest, fields, setFields };
}

export function gridSize() {
  const [grid, setGrid] = createSignal(88);
  function zoom(by: number) {
    setGrid((size) => (by === 0 ? 88 : steps[Math.max(0, Math.min(steps.length - 1, steps.indexOf(size) + by))]!));
  }
  function zoomKey(key: string) {
    if (["plus", "equal", "KP_Add"].includes(key)) zoom(1);
    if (["minus", "KP_Subtract"].includes(key)) zoom(-1);
    if (key === "0") zoom(0);
  }
  const smallest = () => grid() === steps[0];
  const largest = () => grid() === steps.at(-1);
  return { grid, setGrid, zoom, zoomKey, smallest, largest };
}
