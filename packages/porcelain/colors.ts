import { createEffect, feed, setPalette, type Toned } from "@lantharos/adler";
import { colors as tokens } from "./tokens.ts";

const palette = feed<Record<"light" | "dark", Record<string, string>>>("porcelain.palette");
createEffect(() => setPalette(palette()));

export function paletteColor(role: string, base: Toned): Toned {
  return { ...base, role };
}

export const colors = {
  ...tokens,
  soft: paletteColor("soft", { light: "#4b4b4b", dark: "#c4c4c4" }),
  secondary: paletteColor("secondary", { light: "#465f73", dark: "#b6cbe1" }),
  tertiary: paletteColor("tertiary", { light: "#735577", dark: "#dfb8e3" }),
};
