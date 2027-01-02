import type { ClockFace } from "../../commands";

export const faces: Record<ClockFace, { family: string; weight: number; height: number; tracking: number }> = {
  monument: { family: "Open Runde", weight: 600, height: 30, tracking: -0.035 },
  centered: { family: "Open Runde", weight: 600, height: 20, tracking: -0.04 },
  stacked: { family: "Open Runde", weight: 700, height: 26, tracking: -0.03 },
  serif: { family: "Noto Serif", weight: 300, height: 21, tracking: -0.025 },
  heavy: { family: "Noto Sans", weight: 900, height: 20, tracking: -0.05 },
  thin: { family: "Noto Sans", weight: 100, height: 22, tracking: -0.03 },
};

export const parts = ["clock", "widgets", "sign-in"] as const;
export const materials = ["frosted", "fluted", "luca", "maris", "rina", "clear"] as const;
export const widgets = [
  "digital-clock",
  "analog-clock",
  "world-clocks",
  "battery",
  "moon-phase",
  "sun-arc",
  "weather",
] as const;

export type Part = (typeof parts)[number];
export type Widget = (typeof widgets)[number];
