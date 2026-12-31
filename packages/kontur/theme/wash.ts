import type { Toned } from "@lantharos/adler";
import { rgbOf, toHex } from "../color/oklch.ts";

const wash = (hue: number, lightness: number, chroma: number) => toHex(rgbOf({ hue, lightness, chroma }));

/** A calm background in the hue of the picture on it. Text keeps its usual colours. */
export function washOf(hue: number): Record<"rest" | "hover" | "pressed", Toned> {
  const at = (light: number, dark: number): Toned => ({ light: wash(hue, light, 0.045), dark: wash(hue, dark, 0.05) });
  return { rest: at(0.915, 0.315), hover: at(0.895, 0.34), pressed: at(0.875, 0.36) };
}
