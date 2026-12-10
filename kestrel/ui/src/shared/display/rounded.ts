import type Cairo from 'cairo';
import Clutter from 'gi://Clutter';

/** Declares `clutter_rounded_box()` and the rest of Kestrel's corner shape for shaders. */
export const ROUNDED_GLSL = Clutter.rounded_corner_glsl();

export interface CornerShape {
  readonly reach: number;
  readonly exponent: number;
}

export type Corner = 'topRight' | 'bottomRight' | 'bottomLeft' | 'topLeft';

const STEPS = 12;

const INWARD: Record<Corner, [number, number, boolean]> = {
  topRight: [-1, 1, true],
  bottomRight: [-1, -1, false],
  bottomLeft: [1, -1, true],
  topLeft: [1, 1, false],
};

export function cornerShape(radius: number, width: number, height: number): CornerShape {
  const [reach, exponent] = Clutter.rounded_corner_shape(Math.max(0, radius), Math.min(width, height) / 2);
  return { reach, exponent };
}

/** Lines along a corner going clockwise, from where it leaves one side to where it meets the next; `x` and `y` are the box's own corner. */
export function traceCorner(cr: Cairo.Context, corner: Corner, x: number, y: number, { reach, exponent }: CornerShape): void {
  const [across, down, fromTop] = INWARD[corner];
  if (reach <= 0) {
    cr.lineTo(x, y);
    return;
  }
  for (let step = 0; step <= STEPS; step++) {
    const angle = Math.PI / 2 * (fromTop ? 1 - step / STEPS : step / STEPS);
    const [inX, inY] = Clutter.rounded_corner_point(reach, exponent, angle);
    cr.lineTo(x + across * inX, y + down * inY);
  }
}

export function roundedRect(cr: Cairo.Context, x: number, y: number, width: number, height: number, radius: number): void {
  const shape = cornerShape(radius, width, height);
  cr.newSubPath();
  traceCorner(cr, 'topRight', x + width, y, shape);
  traceCorner(cr, 'bottomRight', x + width, y + height, shape);
  traceCorner(cr, 'bottomLeft', x, y + height, shape);
  traceCorner(cr, 'topLeft', x, y, shape);
  cr.closePath();
}

/** How long a rounded square's outline is, for dashes that run along it. */
export function roundedSquareLength(side: number, radius: number): number {
  const { reach, exponent } = cornerShape(radius, side, side);
  let curve = 0;
  let [lastX, lastY] = Clutter.rounded_corner_point(reach, exponent, 0);
  for (let step = 1; step <= STEPS * 4; step++) {
    const [x, y] = Clutter.rounded_corner_point(reach, exponent, Math.PI / 2 * step / (STEPS * 4));
    curve += Math.hypot(x - lastX, y - lastY);
    [lastX, lastY] = [x, y];
  }
  return 4 * (side - 2 * reach) + 4 * curve;
}
