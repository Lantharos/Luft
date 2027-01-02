import { createSignal } from "@lantharos/adler";
import { paletteColor } from "@lantharos/kontur";

export type Tint = "home" | "connections" | "devices" | "look" | "protection" | "system";
export const [activeTint, setActiveTint] = createSignal<Tint>("home");
export const tint = (group: Tint) => paletteColor(group, { light: "#535353", dark: "#777777" });
