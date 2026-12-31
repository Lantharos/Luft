import type { Toned } from "@lantharos/adler";

export const ink = {
  text: { light: "#2a2a27", dark: "#e4e4de" },
  muted: { light: "#7a766f", dark: "#8b8b85" },
  green: { light: "#33793a", dark: "#7aba7c" },
  blue: { light: "#1f6bb0", dark: "#73aceb" },
  red: { light: "#b3362e", dark: "#e58c84" },
  yellow: { light: "#8a6410", dark: "#bda750" },
  magenta: { light: "#93498f", dark: "#cf8ec9" },
  cyan: { light: "#0d7a80", dark: "#39bcc3" },
} satisfies Record<string, Toned>;

export type Ink = keyof typeof ink;
