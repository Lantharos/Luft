import type { PlainMessageId } from "@lantharos/kontur";
import type { AutoHide, Look, PresetName, Shape } from "@luft/taskbar";

export const PRESETS: { value: PresetName; label: PlainMessageId }[] = [
  { value: "classic", label: "settings-taskbar-preset-classic" },
  { value: "centered", label: "settings-taskbar-preset-centered" },
  { value: "mac", label: "settings-taskbar-preset-mac" },
  { value: "two", label: "settings-taskbar-preset-two" },
  { value: "side", label: "settings-taskbar-preset-side" },
];

export const LOOKS: { value: Look; label: PlainMessageId }[] = [
  { value: "glass", label: "settings-taskbar-look-glass" },
  { value: "gradient", label: "settings-taskbar-look-gradient" },
  { value: "solid", label: "settings-taskbar-look-solid" },
  { value: "transparent", label: "settings-taskbar-look-transparent" },
  { value: "accent", label: "settings-taskbar-look-accent" },
];

export const SHAPES: { value: Shape; label: PlainMessageId }[] = [
  { value: "bar", label: "settings-taskbar-shape-bar" },
  { value: "floating", label: "settings-taskbar-shape-floating" },
  { value: "separate", label: "settings-taskbar-shape-separate" },
];

export const AUTO_HIDE: { value: AutoHide; label: PlainMessageId }[] = [
  { value: "never", label: "settings-taskbar-hide-never" },
  { value: "windows", label: "settings-taskbar-hide-windows" },
  { value: "always", label: "settings-taskbar-hide-always" },
];
