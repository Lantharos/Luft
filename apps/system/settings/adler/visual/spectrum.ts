import { oklchOf, rgbOf, toHex } from "../../src/lib/components/pickers/color/oklch";

const lightness = 0.72;
const min = 0.03;
const max = 0.2;

export function point(x: number, y: number) {
  return { hue: Math.min(1, Math.max(0, x)) * 360, chroma: max - Math.min(1, Math.max(0, y)) * (max - min) };
}

export const heightOf = (chroma: number) => (max - chroma) / (max - min);
export const sample = (p: ReturnType<typeof point>) => rgbOf({ ...p, lightness });
export const hex = (p: ReturnType<typeof point>) => toHex(sample(p));

export function fromHex(value: string) {
  const { hue, chroma } = oklchOf(value);
  return point(hue / 360, heightOf(chroma));
}
