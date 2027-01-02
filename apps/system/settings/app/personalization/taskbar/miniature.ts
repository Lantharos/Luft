import {
  edgeOf,
  edgesIn,
  idOf,
  isVerticalEdge,
  layBars,
  marginOf,
  presentIn,
  sizeOf,
  type Box,
  type Edge,
  type Layout,
  type Look,
  type Shape,
} from "@luft/taskbar";

export const SCREEN_WIDTH = 1440;
const BUTTON_SHARE = 0.84;
const DOCK_APPS = 5;
const ALONG: Record<string, number> = { gust: 1, dock: DOCK_APPS, tray: 0.9, status: 2.4, clock: 2.6 };
const ALONG_VERTICAL: Record<string, number> = { gust: 1, dock: 3, tray: 0.9, status: 2.4, clock: 1.4 };

export interface SceneTaskbar extends Layout {
  shown: boolean;
  gust: boolean;
}

export interface LaidIsland {
  elements: string[];
  box: Box;
}

export interface LaidBar {
  edge: Edge;
  vertical: boolean;
  shape: Shape;
  look: Look;
  button: number;
  pad: number;
  clearance: number;
  band: Box | undefined;
  islands: LaidIsland[];
}

const span = (elements: string[], vertical: boolean, button: number) =>
  elements.reduce((sum, element) => sum + button * ((vertical ? ALONG_VERTICAL : ALONG)[element] ?? 1), 0);

export function layTaskbar({ arrangement, bars, gust }: SceneTaskbar, height: number): LaidBar[] {
  const shown = presentIn(arrangement, (element) => gust || element !== "gust");
  const frames = edgesIn(shown).map((edge) => {
    const { shape, look, autoHide } = bars[edge];
    const thickness = sizeOf(bars, shown, edge);
    const button = thickness * BUTTON_SHARE;
    const pad = (thickness - button) / 2;
    return {
      edge,
      vertical: isVerticalEdge(edge),
      shape,
      look,
      thickness,
      margin: marginOf(shape),
      hides: autoHide !== "never",
      button,
      pad,
      inset: pad,
    };
  });
  const sized = shown.map((island) => {
    const { spot, elements } = island;
    const { vertical, button, pad } = frames.find(({ edge }) => edge === edgeOf(spot))!;
    return { id: idOf(island), spot, length: span(elements, vertical, button) + pad * 2 };
  });
  const { bands, islands } = layBars(sized, frames, { width: SCREEN_WIDTH, height });
  return frames.map(({ edge, vertical, shape, look, button, pad, thickness, margin }) => ({
    edge,
    vertical,
    shape,
    look,
    button,
    pad,
    clearance: thickness + margin,
    band: bands.find((band) => band.edge === edge),
    islands: shown
      .filter(({ spot }) => edgeOf(spot) === edge)
      .map((island) => ({ elements: island.elements, box: islands.find(({ id }) => id === idOf(island))! })),
  }));
}
