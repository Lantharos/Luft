import { atTone, contrast, fromHex, seedFromColor, toHex, toneOf, type Rgb } from '../../../appearance/color.js';
import type { Paint } from '../../../appearance/icons/paint.js';
import { GUST_ON_DARK, GUST_ON_LIGHT, type GustFills } from './mark.js';

const MIN_INK_CONTRAST = 3;
const MIN_BACKDROP_CONTRAST = 1.8;
const MIN_SHADE_CONTRAST = 1.6;
const MID_TONE = 50;
const TONES = Array.from({ length: 101 }, (_, tone) => tone);

function over(hex: string, backdrop: Rgb): Rgb {
  const alpha = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1;
  return fromHex(hex).map((channel, index) => Math.round(channel * alpha + backdrop[index] * (1 - alpha))) as Rgb;
}

interface Rating {
  shade: Rgb;
  ink: number;
  backdrop: number;
}

const lowest = (color: Rgb, others: Rgb[], target: number) => Math.min(...others.map(other => contrast(color, other) / target));

function quieterTones(inkTone: number, preferredTone: number, quieter: number): number[] {
  return TONES.filter(tone => (tone - inkTone) * quieter > 0).sort((a, b) => Math.abs(a - preferredTone) - Math.abs(b - preferredTone));
}

function visibleShade(inkHex: string, shadeHex: string, backdrops: Rgb[]): Rgb | null {
  const inks = backdrops.map(backdrop => over(inkHex, backdrop));
  const rate = (shade: Rgb): Rating => ({ shade, ink: lowest(shade, inks, MIN_SHADE_CONTRAST), backdrop: lowest(shade, backdrops, MIN_BACKDROP_CONTRAST) });
  const preferred = rate(over(shadeHex, backdrops[0]));
  if (preferred.ink >= 1 && preferred.backdrop >= 1) return null;
  const palette = seedFromColor(preferred.shade);
  const quieter = toneOf(fromHex(inkHex)) > MID_TONE ? -1 : 1;
  const candidates = quieterTones(toneOf(inks[0]), toneOf(preferred.shade), quieter).map(tone => rate(atTone(palette, tone)));
  const distinct = candidates.filter(candidate => candidate.ink >= 1);
  const pool = distinct.length ? distinct : candidates;
  const score = (candidate: Rating) => distinct.length ? candidate.backdrop : Math.min(candidate.ink, candidate.backdrop);
  return (pool.find(candidate => candidate.backdrop >= 1) ?? pool.reduce((best, candidate) => score(candidate) > score(best) ? candidate : best)).shade;
}

export function gustFills(foreground: string, paint: Paint | null, backdrops: Rgb[]): GustFills {
  const plain = toneOf(fromHex(foreground)) < MID_TONE ? GUST_ON_LIGHT : GUST_ON_DARK;
  const painted = paint && backdrops.every(backdrop => contrast(over(paint.ink, backdrop), backdrop) >= MIN_INK_CONTRAST);
  const chosen = painted ? { ink: paint.ink, shade: paint.shade } : plain;
  const visible = backdrops.length ? visibleShade(chosen.ink, chosen.shade, backdrops) : null;
  return visible ? { ...chosen, shade: toHex(visible) } : chosen;
}
