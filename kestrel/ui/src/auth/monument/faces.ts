import type { ClockFace } from '../lockScreen/look/look.js';

export type Composition = 'corner' | 'top';

export interface Face {
  composition: Composition;
  family: string;
  weight: number;
  height: number;
  tracking: number;
  stacked: boolean;
}

export const FACES: Record<ClockFace, Face> = {
  monument: { composition: 'corner', family: 'Open Runde', weight: 600, height: 0.3, tracking: -0.035, stacked: false },
  centered: { composition: 'top', family: 'Open Runde', weight: 600, height: 0.2, tracking: -0.04, stacked: false },
  stacked: { composition: 'corner', family: 'Open Runde', weight: 700, height: 0.26, tracking: -0.03, stacked: true },
  serif: { composition: 'top', family: 'Noto Serif', weight: 300, height: 0.21, tracking: -0.025, stacked: false },
  heavy: { composition: 'top', family: 'Noto Sans', weight: 900, height: 0.2, tracking: -0.05, stacked: false },
  thin: { composition: 'top', family: 'Noto Sans', weight: 100, height: 0.22, tracking: -0.03, stacked: false },
};

export const STACKED_LINE_HEIGHT = 0.74;
