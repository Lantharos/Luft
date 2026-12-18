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

function depth(part: TaskbarOutline, display: LayerDisplay): number {
  switch (part.edge) {
    case 'top': return part.y + part.height;
    case 'bottom': return display.height - part.y;
    case 'left': return part.x + part.width;
    case 'right': return display.width - part.x;
  }
}

function fullBar(display: LayerDisplay): TaskbarOutline | undefined {
  if (display.taskbarOutlines.length !== 1) return;
  const [bar] = display.taskbarOutlines;
  const vertical = bar.edge === 'left' || bar.edge === 'right';
  const margin = depth(bar, display) - (vertical ? bar.width : bar.height);
  const start = vertical ? bar.y : bar.x;
  const end = start + (vertical ? bar.height : bar.width);
  if (start <= margin && end >= (vertical ? display.height : display.width) - margin) return bar;
}

export function strip(placement: Placement, edge: Edge, display: LayerDisplay): number[] {
  const { width, height } = display;
  const upright = edge === 'left' || edge === 'right';
  const [start, end]: Edge[] = upright ? ['top', 'bottom'] : ['left', 'right'];
  const across = { bottom: [0, -1, height], top: [0, 1, 0], left: [1, 0, 0], right: [-1, 0, width] }[edge];
  const bar = fullBar(display);
  const first = bar?.edge === start ? depth(bar, display) : 0;
  const last = bar?.edge === end ? depth(bar, display) : 0;
  const length = (upright ? height : width) - first - last;
  const bars = Math.max(1, Math.round(BARS_ALONG_THE_LONG_SIDE * length / Math.max(width, height)));
  const onBar = bar?.edge === edge;
  const strip = [
    across[0], across[1], upright ? 0 : 1, upright ? 1 : 0,
    across[2], -first, length, depthOf(placement, display),
    Number(first > 0 || placement.edges.includes(start)), Number(last > 0 || placement.edges.includes(end)), bars, Number(onBar),
  ];
  if (onBar) {
    const from = upright ? bar.y : bar.x;
    const to = from + (upright ? bar.height : bar.width);
    strip.push(from, to, depth(bar, display), bar.radii[0]);
  }
  return strip;
}
