import { connectorOf } from '../../../shared/display/connector.js';
import type { Monitor } from '../../panel/panel.js';
import { Board, type Cell, type Rect } from './grid.js';
import type { Placed } from './store.js';

export interface Spot { board: Board; cell: Cell; rect: Rect; }

export function boardsFor(monitors: readonly Monitor[], primary: number, workArea: (index: number) => Rect, scale: number, rightToLeft: boolean): Board[] {
  return [...monitors].sort((a, b) => Number(b.index === primary) - Number(a.index === primary) || a.index - b.index)
    .map(monitor => new Board(connectorOf(monitor.index), monitor.index, workArea(monitor.index), scale, rightToLeft));
}

/** Where each widget goes: its own cell on its display, or the nearest free one, on the main display when its own is gone. */
export function arrange(placed: readonly Placed[], boards: readonly Board[]): Map<string, Spot> {
  const spots = new Map<string, Spot>();
  const taken: Rect[] = [];
  for (const widget of placed) {
    const board = boards.find(candidate => candidate.display === widget.display) ?? boards[0];
    if (!board.fits(widget.size)) continue;
    const wanted = board.clamp(widget, widget.size);
    const cell = board.nearestFree(wanted, widget.size, taken) ?? wanted;
    const rect = board.rectOf(cell, widget.size);
    spots.set(widget.id, { board, cell, rect });
    taken.push(rect);
  }
  return spots;
}
