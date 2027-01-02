import type { Display, Mode } from "../../commands";
import { inRow, isValidLayout, normalized, snap, type Rect } from "./layout";

/** A display as it could stand, in the mode it would use. */
export interface Placement extends Display {
  mode: Mode;
}

export const place = (display: Display): Placement => ({
  ...display,
  mode:
    display.modes.find(({ current }) => current) ??
    display.modes.find(({ preferred }) => preferred) ??
    display.modes[0]!,
});

export const resolution = (mode: Mode) => mode.width + " × " + mode.height;

export function bounds({ id, x, y, scale, transform, mode: { width, height } }: Placement) {
  const turned = transform % 2;
  return {
    id,
    x,
    y,
    width: Math.round((turned ? height : width) / scale),
    height: Math.round((turned ? width : height) / scale),
  };
}

const inOrder = (heads: Placement[]) =>
  heads
    .filter((head) => head.enabled)
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map(bounds);

const placed = (heads: Placement[], layout: Rect[]) =>
  heads.map((head) => {
    const place = layout.find((box) => box.id === head.id);
    return place ? { ...head, x: place.x, y: place.y } : head;
  });

/** Closes gaps and overlaps by moving each display to the nearest edge that’s free. */
function tidy(heads: Placement[]) {
  const boxes = inOrder(heads);
  const layout = isValidLayout(boxes)
    ? boxes
    : boxes.reduce<Rect[]>(
        (done, box) => [...done, done.length ? snap([...done, box], box.id, box.x, box.y)! : box],
        [],
      );
  return placed(heads, normalized(layout));
}

/** Changes one display. Those beside or below it follow the edge they stand at. */
export function reshape(heads: Placement[], id: string, patch: Partial<Placement>) {
  const head = heads.find((other) => other.id === id)!;
  const next = { ...head, ...patch };
  const before = bounds(head);
  const after = bounds(next);
  return tidy(
    heads.map((other) => {
      if (other.id === id) return next;
      return {
        ...other,
        x: other.x >= before.x + before.width ? other.x + after.width - before.width : other.x,
        y: other.y >= before.y + before.height ? other.y + after.height - before.height : other.y,
      };
    }),
  );
}

/** Turns a display on at the right of the others. */
export function turnOn(heads: Placement[], id: string) {
  const edge = inOrder(heads).reduce((right, box) => (box.x + box.width > right.x + right.width ? box : right));
  return reshape(heads, id, { enabled: true, x: edge.x + edge.width, y: edge.y });
}

/** Puts displays that showed the same thing next to each other, as they stood before if that’s known. */
export function apart(heads: Placement[], original: Placement[]) {
  const before = heads.map((head, i) => ({ ...head, x: original[i]!.x, y: original[i]!.y }));
  const stood = new Set(original.map(({ x, y }) => x + "," + y)).size === original.length;
  return stood ? tidy(before) : placed(heads, inRow(inOrder(heads)));
}

export const scales = (mode: Mode) =>
  Array.from({ length: 13 }, (_, i) => 1 + i / 4).filter(
    (scale) => scale === 1 || (mode.width / scale >= 800 && mode.height / scale >= 480),
  );

export const closest = (values: number[], target: number) =>
  values.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
