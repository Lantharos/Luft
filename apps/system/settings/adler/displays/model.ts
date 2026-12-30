import { inRow, isValidLayout, normalized } from "./layout";

type RawMode = [string, number, number, number, boolean, boolean, boolean];
type RawHead = [[string, string, string, string], boolean, boolean, boolean, [number, number, number, number], RawMode[]];
export type DisplayState = [serial: number, rotatesItself: boolean, heads: RawHead[]];

export function parse([[id, make, model, serial], builtin, enabled, direct, [x, y, scale, transform], raw]: RawHead) {
  const modes = raw.map(([key, width, height, millihertz, preferred, current, variable]) => ({
    key,
    width,
    height,
    hz: millihertz / 1000,
    preferred,
    current,
    variable,
  }));
  return {
    id,
    key: [make, model, serial].join(":"),
    direct,
    name: [make, model].join(" ").trim() || id,
    enabled,
    builtin,
    x,
    y,
    scale: scale || 1,
    transform,
    modes,
    mode: modes.find((mode) => mode.current) ?? modes.find((mode) => mode.preferred) ?? modes[0]!,
  };
}

export type Display = ReturnType<typeof parse>;
export type Mode = Display["mode"];

export const resolution = (mode: Mode) => mode.width + " × " + mode.height;

export function bounds({ id, x, y, scale, transform, mode: { width, height } }: Display) {
  const turned = transform % 2;
  return {
    id,
    x,
    y,
    width: Math.round((turned ? height : width) / scale),
    height: Math.round((turned ? width : height) / scale),
  };
}

export function tidy(heads: Display[]) {
  const active = heads.filter((head) => head.enabled).sort((a, b) => a.x - b.x || a.y - b.y);
  const boxes = active.map(bounds);
  const layout = isValidLayout(boxes) ? normalized(boxes) : inRow(boxes);
  return heads.map((head) => {
    const place = layout.find((box) => box.id === head.id);
    return place ? { ...head, x: place.x, y: place.y } : head;
  });
}

export const scales = (mode: Mode) =>
  Array.from({ length: 13 }, (_, i) => 1 + i / 4).filter(
    (scale) => scale === 1 || (mode.width / scale >= 800 && mode.height / scale >= 480),
  );

export const closest = (values: number[], target: number) =>
  values.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
