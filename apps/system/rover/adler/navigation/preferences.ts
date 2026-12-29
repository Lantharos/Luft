import { batch, createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import type { Browser } from "../model.ts";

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

export function preferences(app: Browser, apply: (mode: Mode) => void) {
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
      untrack(() => {
        if (app.location()?.startsWith("recent:")) return;
        app.sortBy(orders[data.sortBy ?? "name"]);
        app.reverse(data.sortAsc === false);
      });
      if (data.gridSize && steps.includes(data.gridSize)) sizing.setGrid(data.gridSize);
    });
  });
  createEffect(() => {
    const uri = app.location(),
      layout = initial();
    if (!uri || !layout) return;
    const path = untrack(() => app.folder()!.address);
    const mode = modes.get(path) ?? layout.folderViewModes?.[path];
    if (mode) untrack(() => apply(mode));
  });
  let last = "";
  createEffect(() => {
    if (!initial() || !app.location() || app.location() === "recent:///") return;
    const value = {
      groupBy: app.groupBy(),
      listColumns: fields(),
      detailsOpen: app.details(),
      showHidden: app.hidden(),
      gridSize: sizing.grid(),
      sortBy: saved[app.sort()],
      sortAsc: !app.descending(),
    };
    const next = JSON.stringify(value);
    if (last && last !== next) post("rover.layout", value);
    last = next;
  });
  function view(mode: Mode) {
    const path = app.folder()?.address;
    if (!path) return;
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
