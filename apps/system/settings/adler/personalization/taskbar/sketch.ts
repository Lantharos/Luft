import { edgeOf, edgesIn, idOf, layBars, SMALLEST, type Edge, type Preset } from "@luft/taskbar";

export const WIDTH = 72;
export const HEIGHT = 45;
const THIN = 3.5;
const THICK = 6;
const MARGIN = 3;
const INSET = 1.5;
const LENGTHS: Record<string, number> = { gust: 5, dock: 22, tray: 3, status: 7, clock: 6 };

export function sketch({ arrangement, bars }: Preset) {
  const frames = edgesIn(arrangement).map((edge) => {
    const { shape, size } = bars[edge]!;
    return {
      edge,
      shape,
      thickness: size < SMALLEST ? THIN : THICK,
      margin: shape === "bar" ? 0 : MARGIN,
      hides: false,
      inset: INSET,
    };
  });
  const lengths = arrangement.map((island) => ({
    id: idOf(island),
    spot: island.spot,
    length: island.elements.reduce((sum, element) => sum + LENGTHS[element], 0),
  }));
  const { bands, islands } = layBars(lengths, frames, { width: WIDTH, height: HEIGHT });
  const joined = (edge: Edge) => bands.some((band) => band.edge === edge);
  return { bands, islands: islands.map((island) => (joined(edgeOf(island.spot)) ? within(island) : island)) };
}

const within = <T extends { x: number; y: number; width: number; height: number }>(box: T) => ({
  ...box,
  x: box.x + 1,
  y: box.y + 1,
  width: box.width - 2,
  height: box.height - 2,
});
