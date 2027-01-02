import { addToSources, library, removeFromSources, sources, type Made } from "../commands.ts";

export const layouts = () => library().layouts;
export const methods = () => library().methods;

const all = (kind: Made["kind"]) => (kind === "layout" ? layouts() : methods());

export const inSources = ({ kind, id }: Made) =>
  !!(kind === "layout" ? sources()?.layouts : sources()?.methods)?.includes(id);
export const use = (made: Made, used: boolean) => void (used ? addToSources(made) : removeFromSources(made));

/** The layout that’s typed with first. */
export const mainSource = () => sources()?.layouts[0] ?? null;

export const exists = ({ kind, id }: Made) => all(kind).some((each) => each.id === id);

export function first(): Made | null {
  const [layout, method] = [layouts()[0], methods()[0]];
  if (layout) return { kind: "layout", id: layout.id };
  return method ? { kind: "method", id: method.id } : null;
}
