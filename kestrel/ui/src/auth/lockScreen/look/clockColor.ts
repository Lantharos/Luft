import { atTone, seedFromPicture, toHex, toneOf, type Rgb } from '../../../appearance/color.js';
import type { LockLook, Material } from './look.js';
import { shares, type Place } from './places.js';

const SEE_THROUGH: Material[] = ['clear', 'rina'];
const LIGHT_PICTURE = 62;
const DARK_INK = 24;
const LIGHT_INK = 95;
const CHROMA = 0.05;

export const CLOCK_COLORS = ['#ffffff', '#f3e9d2', '#f2c48d', '#f5b5c4', '#ff8f70', '#bcdcb2', '#a9cdf5', '#c9b8f0', '#1d1d1f'];

function clockTone(samples: Rgb[], place: Place): number {
  const rows = Math.round(Math.sqrt(samples.length));
  const columns = Math.max(1, Math.round(samples.length / rows));
  const [across, down] = shares(place);
  const third = (share: number, count: number, index: number) => Math.min(2, Math.floor(index * 3 / count)) === Math.round(share * 2);
  const behind = samples.filter((_sample, index) => third(down, rows, Math.floor(index / columns)) && third(across, columns, index % columns));
  return behind.reduce((sum, sample) => sum + toneOf(sample), 0) / behind.length;
}

function seesLight(material: Material, place: Place, samples: Rgb[], dark: boolean): boolean {
  return SEE_THROUGH.includes(material) && samples.length ? clockTone(samples, place) > LIGHT_PICTURE : !dark;
}

export function clockColor({ clockColor, material, places }: LockLook, samples: Rgb[], dark: boolean): string {
  if (clockColor) return clockColor;
  const { hue, chroma } = seedFromPicture(samples);
  return toHex(atTone({ hue, chroma: Math.min(chroma, CHROMA) }, seesLight(material, places.clock, samples, dark) ? DARK_INK : LIGHT_INK));
}
