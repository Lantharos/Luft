import Cogl from 'gi://Cogl';

import type { Frost } from '../../../core/stage/background/frost.js';
import type { Material } from './look.js';

export type Scheme = 'dark' | 'light';

const white = (alpha: number) => new Cogl.Color({ red: 250, green: 250, blue: 252, alpha: Math.round(alpha * 255) });
const black = (alpha: number) => new Cogl.Color({ red: 8, green: 10, blue: 14, alpha: Math.round(alpha * 255) });

type Glass = Omit<Frost, 'name'>;

const GLASS: Record<Material, Record<Scheme, Glass>> = {
  frosted: {
    dark: { radius: 90, downscale: 4, brightness: 0.65, saturation: 1, wash: null, fluted: false },
    light: { radius: 90, downscale: 4, brightness: 1, saturation: 1.5, wash: white(0.3), fluted: false },
  },
  fluted: {
    dark: { radius: 8, downscale: 1, brightness: 1, saturation: 1, wash: null, fluted: true },
    light: { radius: 8, downscale: 1, brightness: 1, saturation: 1, wash: null, fluted: true },
  },
  luca: {
    dark: { radius: 36, downscale: 2, brightness: 0.78, saturation: 1.35, wash: white(0.05), fluted: false },
    light: { radius: 36, downscale: 2, brightness: 1.02, saturation: 1.4, wash: white(0.22), fluted: false },
  },
  maris: {
    dark: { radius: 300, downscale: 32, brightness: 0.75, saturation: 1.25, wash: black(0.3), fluted: false },
    light: { radius: 300, downscale: 32, brightness: 1, saturation: 1.3, wash: white(0.42), fluted: false },
  },
  niko: {
    dark: { radius: 60, downscale: 4, brightness: 0.62, saturation: 0.5, wash: black(0.12), fluted: false },
    light: { radius: 60, downscale: 4, brightness: 1.04, saturation: 0.55, wash: white(0.32), fluted: false },
  },
  rina: {
    dark: { radius: 10, downscale: 1, brightness: 0.94, saturation: 1.1, wash: null, fluted: false },
    light: { radius: 10, downscale: 1, brightness: 1, saturation: 1.1, wash: null, fluted: false },
  },
  clear: {
    dark: { radius: 0, downscale: 1, brightness: 1, saturation: 1, wash: null, fluted: false },
    light: { radius: 0, downscale: 1, brightness: 1, saturation: 1, wash: null, fluted: false },
  },
};

export const materialFrost = (material: Material, scheme: Scheme): Frost => ({ name: `lock-${material}-${scheme}`, ...GLASS[material][scheme] });
