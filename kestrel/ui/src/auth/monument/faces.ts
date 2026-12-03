import type { ClockFace } from '../lockScreen/look/look.js';

export interface Face {
  family: string;
  weight: number;
  height: number;
  tracking: number;
  stacked: boolean;
}

export const FACES: Record<ClockFace, Face> = {
  monument: { family: 'Open Runde', weight: 600, height: 0.3, tracking: -0.035, stacked: false },
  centered: { family: 'Open Runde', weight: 600, height: 0.2, tracking: -0.04, stacked: false },
  stacked: { family: 'Open Runde', weight: 700, height: 0.26, tracking: -0.03, stacked: true },
  serif: { family: 'Noto Serif', weight: 300, height: 0.21, tracking: -0.025, stacked: false },
  heavy: { family: 'Noto Sans', weight: 900, height: 0.2, tracking: -0.05, stacked: false },
  thin: { family: 'Noto Sans', weight: 100, height: 0.22, tracking: -0.03, stacked: false },
};

export const STACKED_LINE_HEIGHT = 0.74;
