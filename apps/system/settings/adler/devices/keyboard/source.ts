import type { InputMethod, Layout } from "../../commands";

export type SourceType = "xkb" | "ibus";

export interface Source {
  type: SourceType;
  id: string;
  name: string;
  link: string | null;
}

const KEYBOARDS_ENGINE = "keyboards:";

export function fromLayout(layout: Layout): Source {
  return {
    type: "xkb",
    id: layout.id,
    name: layout.name,
    link: layout.custom ? `luft-keyboards:layout/${encodeURIComponent(layout.id)}` : null,
  };
}

export function fromMethod(method: InputMethod): Source {
  const own = method.id.startsWith(KEYBOARDS_ENGINE);
  return {
    type: "ibus",
    id: method.id,
    name: method.name,
    link: own ? `luft-keyboards:method/${encodeURIComponent(method.id.slice(KEYBOARDS_ENGINE.length))}` : null,
  };
}
