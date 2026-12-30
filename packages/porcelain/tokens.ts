import type { Toned } from "@lantharos/adler";

export const colors = {
  text: { role: "text", light: "#242321", dark: "#e2e2e2", lightContrast: "#000000", darkContrast: "#ffffff" },
  muted: { role: "muted", light: "#625e59", dark: "#999999", lightContrast: "#242321", darkContrast: "#e2e2e2" },
  accent: { role: "accent", light: "#1b1b19", dark: "#f3f3ef" },
  accentText: { role: "accentText", light: "#ffffff", dark: "#181817" },
  surface: { role: "surface", light: "#fbfbf9", dark: "#1f1f1f" },
  toolbar: { role: "toolbar", light: "#f1efec", dark: "#303030" },
  pressed: { role: "pressed", light: "#ffffff", dark: "#505050" },
  recess: { role: "recess", light: "#eeebe7", dark: "#171717" },
  edge: { light: "#2517070a", dark: "#fff9ef0e" },
  raised: { light: "#3428140e", dark: "#e2e2e20b" },
  hover: { light: "#34281414", dark: "#e2e2e212" },
  selected: { light: "#34281420", dark: "#e2e2e21f" },
  line: { light: "#12090017", dark: "#ffffff14", lightContrast: "#12090065", darkContrast: "#ffffff65" },
  glass: { role: "glass", light: "#fbf9f4cc", dark: "#13131385" },
  field: { light: "#ffffff99", dark: "#0000003b" },
} satisfies Record<string, Toned>;
