export type Layout =
  | { id: number }
  | {
      /** Stays the same while the divider moves. */
      key: number;
      split: "row" | "column";
      at: number;
      first: Layout;
      second: Layout;
    };

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Pane {
  id: number;
  box: Box;
}

export interface Divider {
  key: number;
  split: "row" | "column";
  at: number;
  box: Box;
  /** How far the divider can go. */
  room: number;
}

export const GAP = 6;
const LEAST = 0.1;

export function panesOf(layout: Layout): number[] {
  return "id" in layout ? [layout.id] : [...panesOf(layout.first), ...panesOf(layout.second)];
}

export function split(layout: Layout, id: number, by: "row" | "column", added: number, key: number): Layout {
  if ("id" in layout)
    return layout.id === id ? { key, split: by, at: 0.5, first: layout, second: { id: added } } : layout;
  return {
    ...layout,
    first: split(layout.first, id, by, added, key),
    second: split(layout.second, id, by, added, key),
  };
}

export function without(layout: Layout, id: number): Layout | null {
  if ("id" in layout) return layout.id === id ? null : layout;
  const first = without(layout.first, id);
  const second = without(layout.second, id);
  return first && second ? { ...layout, first, second } : (first ?? second);
}

export function moved(layout: Layout, key: number, at: number): Layout {
  if ("id" in layout) return layout;
  if (layout.key === key) return { ...layout, at: Math.min(1 - LEAST, Math.max(LEAST, at)) };
  return { ...layout, first: moved(layout.first, key, at), second: moved(layout.second, key, at) };
}

/** Where everything goes in a box. */
export function place(layout: Layout, box: Box): { panes: Pane[]; dividers: Divider[] } {
  if ("id" in layout) return { panes: [{ id: layout.id, box }], dividers: [] };
  const { key, at } = layout;
  const row = layout.split === "row";
  const room = Math.max(0, (row ? box.width : box.height) - GAP);
  const share = Math.round(room * at);
  const { x, y, width, height } = box;
  const first = place(layout.first, row ? { x, y, width: share, height } : { x, y, width, height: share });
  const second = place(
    layout.second,
    row
      ? { x: x + share + GAP, y, width: room - share, height }
      : { x, y: y + share + GAP, width, height: room - share },
  );
  const between = row ? { x: x + share, y, width: GAP, height } : { x, y: y + share, width, height: GAP };
  return {
    panes: [...first.panes, ...second.panes],
    dividers: [{ key, split: layout.split, at, box: between, room }, ...first.dividers, ...second.dividers],
  };
}

const DIRECTIONS: Record<string, [number, number]> = { Left: [-1, 0], Right: [1, 0], Up: [0, -1], Down: [0, 1] };

/** The closest pane in the direction of an arrow key. */
export function beside(panes: Pane[], id: number, key: string): number | undefined {
  const [right, down] = DIRECTIONS[key]!;
  const middle = ({ box }: Pane) => [box.x + box.width / 2, box.y + box.height / 2] as const;
  const [x, y] = middle(panes.find((pane) => pane.id === id)!);
  let best: number | undefined;
  let shortest = Infinity;
  for (const pane of panes) {
    const [px, py] = middle(pane);
    const ahead = (px - x) * right + (py - y) * down;
    if (ahead <= 0) continue;
    const distance = ahead + 2 * (Math.abs((px - x) * down) + Math.abs((py - y) * right));
    if (distance < shortest) [best, shortest] = [pane.id, distance];
  }
  return best;
}
