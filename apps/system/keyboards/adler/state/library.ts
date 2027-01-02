import { feed } from "@lantharos/adler/shell";
import { ask } from "./request.ts";
import type { LayoutEntry, MethodEntry } from "../types.ts";

export interface Made {
  kind: "layout" | "method";
  id: string;
}

const ENGINE_PREFIX = "keyboards:";

const library = feed<{ layouts: LayoutEntry[]; methods: MethodEntry[] }>("keyboards.library");
const sources = feed<[kind: string, id: string][]>("keyboards.sources");

export const layouts = () => library()?.layouts ?? [];
export const methods = () => library()?.methods ?? [];

export const inSources = ({ kind, id }: Made) => {
  const [type, name] = kind === "layout" ? ["xkb", id] : ["ibus", ENGINE_PREFIX + id];
  return !!sources()?.some(([each, source]) => each === type && source === name);
};
export const addToSources = ({ kind, id }: Made, used: boolean) => ask(kind === "layout" ? "layouts" : "methods", "use", { id, used });

/** The layout that’s typed with first. */
export const mainSource = () => sources()?.find(([kind]) => kind === "xkb")?.[1] ?? null;

export const exists = ({ kind, id }: Made) => (kind === "layout" ? layouts() : methods()).some((each) => each.id === id);

export function first(): Made | null {
  const [layout, method] = [layouts()[0], methods()[0]];
  if (layout) return { kind: "layout", id: layout.id };
  return method ? { kind: "method", id: method.id } : null;
}
