import { type Color, type DrawnLine } from "@lantharos/adler";
import { ceilingOf, colors, Graph, peakOf } from "@lantharos/kontur";
import { count, points, ticks } from "../../monitor/monitor.ts";
import { settings } from "../../monitor/settings.ts";
import type { Tick } from "../../monitor/types.ts";

export interface Line {
  value: (tick: Tick) => number | null | undefined;
  color?: Color;
}

export interface HistoryProps {
  label: string;
  /** The first is on top, with its area filled. */
  lines: Line[];
  /** The value at the top, or left out for one that follows the highest value. */
  most?: number;
  /** The least the top can stand for. */
  floor?: number;
  binary?: boolean;
  guides?: number;
  /** Shows only the newest readings, for a graph too small for them all. */
  small?: boolean;
}

const FILL = 0.14;
const FEW = 30;

/** What readings were like over the last while. */
export function History({ label, lines, most, floor = 1, binary, guides, small }: HistoryProps) {
  const room = () => (small ? Math.min(FEW, points()) : points());
  const drawn = (): DrawnLine[] =>
    lines.map(({ value, color = colors.accent }, index) => ({
      values: ticks().map((tick) => value(tick) ?? null),
      color,
      fill: index ? 0 : FILL,
    }));
  return (
    <Graph
      label={label}
      lines={drawn}
      count={count}
      points={room}
      most={() => most ?? ceilingOf(peakOf(drawn(), room()), floor, binary)}
      slides={() => settings().animateGraphs}
      guides={guides}
      thickness={small ? 1.5 : undefined}
    />
  );
}
