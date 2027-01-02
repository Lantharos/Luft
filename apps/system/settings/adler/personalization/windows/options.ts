import type { PlainMessageId } from "@lantharos/kontur";
import type { NewWindows, TilingMode, TilingGaps, TilingLayout } from "../../commands";

export const MODES: { value: TilingMode; label: PlainMessageId }[] = [
  { value: "off", label: "settings-tiling-mode-off" },
  { value: "tiling", label: "settings-tiling-mode-tiling" },
  { value: "scrolling", label: "settings-tiling-mode-scrolling" },
];

export const LAYOUTS: { value: TilingLayout; label: PlainMessageId }[] = [
  { value: "dwindle", label: "settings-tiling-layout-dwindle" },
  { value: "master", label: "settings-tiling-layout-master" },
];

export const GAPS: { value: TilingGaps; label: PlainMessageId; pixels: number }[] = [
  { value: "none", label: "settings-tiling-gaps-none", pixels: 0 },
  { value: "small", label: "settings-tiling-gaps-small", pixels: 5 },
  { value: "medium", label: "settings-tiling-gaps-medium", pixels: 10 },
  { value: "large", label: "settings-tiling-gaps-large", pixels: 20 },
];

export const NEW_WINDOWS: { value: NewWindows; label: PlainMessageId }[] = [
  { value: "beside-focused", label: "settings-tiling-new-beside" },
  { value: "at-end", label: "settings-tiling-new-at-end" },
];
