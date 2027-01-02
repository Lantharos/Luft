import type { Toned } from "@lantharos/adler";
import { oklchOf, rgbOf, toHex } from "@lantharos/kontur";

const wash = (hue: number, lightness: number, chroma: number) => toHex(rgbOf({ hue, lightness, chroma }));

/** A calm background in the hue of the picture on it. Text keeps its usual colours. */
export function washOf(hue: number): Record<"rest" | "hover" | "pressed", Toned> {
  const at = (light: number, dark: number): Toned => ({ light: wash(hue, light, 0.045), dark: wash(hue, dark, 0.05) });
  return { rest: at(0.915, 0.315), hover: at(0.895, 0.34), pressed: at(0.875, 0.36) };
}

const DEEP = { lightness: 0.34, chroma: 0.075 };

/** A dark background for white text, in the colour a brand goes by or else the hue of its icon. */
export function deepOf(brand: string | null | undefined, hue: number | null) {
  const { hue: turn, chroma } = brand ? oklchOf(brand) : { hue: hue ?? 0, chroma: hue === null ? 0 : DEEP.chroma };
  return toHex(rgbOf({ hue: turn, lightness: DEEP.lightness, chroma: Math.min(chroma, DEEP.chroma) }));
}
