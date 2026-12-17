import type { LayerArea, LayerDisplay, Rect, TaskbarOutline } from '@luft/extension-api';

export type Edge = 'bottom' | 'top' | 'left' | 'right';

/** Which edges glow, and how far in they reach as a share of the display's short side. */
export interface Placement {
  edges: readonly Edge[];
  reach: number;
}

const SHARE_ALL_AROUND = 2 / 3;
const LARGEST_SHARE_AROUND = 0.5;
const BARS_ALONG_THE_LONG_SIDE = 36;

const depthOf = ({ edges, reach }: Placement, { width, height }: { width: number; height: number }) =>
  Math.round(Math.min(width, height) * (edges.length > 2 ? Math.min(reach * SHARE_ALL_AROUND, LARGEST_SHARE_AROUND) : reach));

/** A band along each edge. Edges that are off get no band, so they cost nothing. */
export function edgeAreas(placement: Placement, display: LayerArea): Rect[] {
  const { width, height } = display;
  const depth = depthOf(placement, display);
  const band: Record<Edge, Rect> = {
    bottom: { x: 0, y: height - depth, width, height: depth },
    top: { x: 0, y: 0, width, height: depth },
    left: { x: 0, y: 0, width: depth, height },
    right: { x: width - depth, y: 0, width: depth, height },
  };
  return placement.edges.map(edge => band[edge]);
}

function depth(edge: Edge, part: TaskbarOutline, display: LayerDisplay): number {
  switch (edge) {
    case 'top': return part.y + part.height;
    case 'bottom': return display.height - part.y;
    case 'left': return part.x + part.width;
    case 'right': return display.width - part.x;
  }
}

export function strip(placement: Placement, edge: Edge, display: LayerDisplay): number[] {
  const { width, height, taskbarOutlines } = display;
  const upright = edge === 'left' || edge === 'right';
  const [start, end]: Edge[] = upright ? ['top', 'bottom'] : ['left', 'right'];
  const across = { bottom: [0, -1, height], top: [0, 1, 0], left: [1, 0, 0], right: [-1, 0, width] }[edge];
  const inset = (side: Edge) => {
    const neighbour = taskbarOutlines.find(part => {
      if (part.edge !== side) return false;
      const margin = depth(side, part, display) - (upright ? part.height : part.width);
      return depth(edge, part, display) - (upright ? part.width : part.height) <= margin;
    });
    return neighbour ? depth(side, neighbour, display) : 0;
  };
  const first = inset(start);
  const last = inset(end);
  const length = (upright ? height : width) - first - last;
  const bars = Math.max(1, Math.round(BARS_ALONG_THE_LONG_SIDE * length / Math.max(width, height)));
  const pieces = taskbarOutlines.filter(part => part.edge === edge);
  const strip = [
    across[0], across[1], upright ? 0 : 1, upright ? 1 : 0,
    across[2], -first, length, depthOf(placement, display),
    Number(first > 0 || placement.edges.includes(start)), Number(last > 0 || placement.edges.includes(end)), bars, pieces.length,
  ];
  for (const part of pieces) {
    const from = (upright ? part.y : part.x) - first;
    const to = from + (upright ? part.height : part.width);
    strip.push(from, to, depth(edge, part, display), part.radii[0]);
  }
  return strip;
}
