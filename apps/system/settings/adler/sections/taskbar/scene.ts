import { colors } from "@luft/porcelain";
import type { Style } from "@lantharos/adler";
import {
  FADE,
  edgesIn,
  edgeOf,
  elementsOn,
  idOf,
  isVerticalEdge,
  layBars,
  presentIn,
  sizeOf,
  type Box,
  type Edge,
  type Layout,
  type Look,
  type Screen,
} from "../../../../../../packages/web/taskbar/src/index";

export function paint(look: Look, edge: Edge): Style {
  switch (look) {
    case "accent":
      return { background: colors.accent };
    case "solid":
      return { background: colors.toolbar };
    case "transparent":
      return {};
    case "gradient":
      return { background: FADE, backgroundFade: edge };
    case "glass":
      return { background: colors.glass };
  }
}

export interface Part extends Box {
  element: string;
}

export function scene(layout: Layout, screen: Screen, icons: number, gust: boolean, editing: boolean) {
  const shown = presentIn(layout.arrangement, (el) => el !== "gust" || gust);
  const frames = edgesIn(shown).map((edge) => {
    const { shape, autoHide } = layout.bars[edge];
    return {
      edge,
      shape,
      thickness: sizeOf(layout.bars, shown, edge) * (editing ? 0.62 : 0.5),
      margin: shape === "bar" ? 0 : 5,
      hides: autoHide !== "never",
      inset: 5,
    };
  });
  const count = Math.max(1, icons);
  const sizes = shown.map((island) => {
    const frame = frames.find(({ edge }) => edgeOf(island.spot) === edge)!;
    const vertical = isVerticalEdge(frame.edge);
    const elements = elementsOn(shown, frame.edge);
    const length = vertical ? screen.height : screen.width;
    const slots = elements.length + (elements.includes("dock") ? count - 1 : 0);
    const room = Math.max(8, Math.floor((length - (editing ? 84 : 52)) / slots));
    const size = Math.min(editing ? 20 : 16, frame.thickness - 5, room);
    const lengths: Record<string, number> = {
      gust: size + 5,
      dock: count * (size + 3) + 3,
      tray: size,
      status: size + 11,
      clock: size + 4,
    };
    const parts = island.elements.map((element) => ({ element, length: lengths[element] ?? size + 4 }));
    const handle = editing && parts.length > 1 ? 14 : 0;
    return {
      id: idOf(island),
      spot: island.spot,
      size,
      handle,
      parts,
      length: parts.reduce((n, part) => n + part.length, handle + 6),
    };
  });
  const { bands, islands } = layBars(sizes, frames, screen);
  return {
    bands,
    islands: islands.map((box) => {
      const { size, handle, parts } = sizes.find(({ id }) => id === box.id)!;
      const vertical = isVerticalEdge(box.edge);
      let offset = 3;
      const slice = (length: number) => {
        const { x, y, width, height } = box;
        const result = vertical
          ? { x, y: y + offset, width, height: length }
          : { x: x + offset, y, width: length, height };
        offset += length;
        return result;
      };
      return {
        ...box,
        size,
        handle: handle ? slice(handle) : undefined,
        parts: parts.map(({ element, length }): Part => ({ element, ...slice(length) })),
      };
    }),
  };
}

export type Scene = ReturnType<typeof scene>;
