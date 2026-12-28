import type { Toned } from "@lantharos/adler";

export const colors = {
  text: { light: "#242321", dark: "#f7f5f2", lightContrast: "#000000", darkContrast: "#ffffff" },
  muted: { light: "#625e59", dark: "#bbb6af", lightContrast: "#242321", darkContrast: "#f7f5f2" },
  accent: { light: "#94603c", dark: "#edb187" },
  surface: { light: "#fcfbf9", dark: "#211f1d" },
  toolbar: { light: "#f1efec", dark: "#343130" },
  pressed: { light: "#ffffff", dark: "#53504d" },
  recess: { light: "#eeebe7", dark: "#171615" },
  edge: { light: "#2517070a", dark: "#fff9ef0e" },
  raised: { light: "#3428140e", dark: "#fffcf311" },
  hover: { light: "#34281414", dark: "#fffcf317" },
  selected: { light: "#34281420", dark: "#fffcf324" },
  line: { light: "#12090017", dark: "#ffffff14", lightContrast: "#12090065", darkContrast: "#ffffff65" },
  glass: { light: "#fbf9f4cc", dark: "#131110a8" },
  field: { light: "#ffffff99", dark: "#0604003b" },
} satisfies Record<string, Toned>;
