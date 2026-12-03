import { shares, type Place } from '../lockScreen/look/places.js';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function anchored(place: Place, width: number, height: number, area: Rect): Rect {
  const [across, down] = shares(place);
  return { x: area.x + (area.width - width) * across, y: area.y + (area.height - height) * down, width, height };
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const inside = (rect: Rect, area: Rect): boolean =>
  rect.x >= area.x && rect.y >= area.y && rect.x + rect.width <= area.x + area.width && rect.y + rect.height <= area.y + area.height;

/** Moves a box above or below whatever it lands on, staying within the area, for screens too small for every place. */
export function clearOf(rect: Rect, taken: readonly Rect[], area: Rect, gap: number): Rect {
  let moved = rect;
  for (const other of taken) {
    if (!overlaps(moved, other)) continue;
    const below = other.y + other.height + gap;
    const y = below + moved.height <= area.y + area.height ? below : other.y - gap - moved.height;
    moved = { ...moved, y: Math.max(area.y, y) };
  }
  return moved;
}

/** The largest size from `least` to `most` whose box stays inside the area and clear of what's taken. */
export function largestFitting(box: (size: number) => Rect, area: Rect, taken: readonly Rect[], least: number, most: number): number {
  const fits = (size: number) => {
    const rect = box(size);
    return inside(rect, area) && taken.every(other => !overlaps(rect, other));
  };
  if (fits(most)) return most;
  let [low, high] = [least, most];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}
