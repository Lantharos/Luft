import { feed, type Toned } from "@lantharos/adler";
import { colors as tokens } from "./tokens.ts";

const palette = feed<Record<"light" | "dark", Record<string, string>>>("porcelain.palette");

export function paletteColor(name: string, base: Toned): Toned {
  return {
    ...base,
    get light() {
      return palette()?.light[name] ?? base.light;
    },
    get dark() {
      return palette()?.dark[name] ?? base.dark;
    },
  };
}

export const colors = {
  ...tokens,
  surface: paletteColor("surface", tokens.surface),
  glass: paletteColor("glass", tokens.glass),
  text: paletteColor("text", tokens.text),
  soft: paletteColor("soft", { light: "#4b4b4b", dark: "#c4c4c4" }),
  muted: paletteColor("muted", tokens.muted),
  accent: paletteColor("accent", tokens.accent),
  secondary: paletteColor("secondary", { light: "#465f73", dark: "#b6cbe1" }),
  tertiary: paletteColor("tertiary", { light: "#735577", dark: "#dfb8e3" }),
  accentText: paletteColor("accentText", tokens.accentText),
};
